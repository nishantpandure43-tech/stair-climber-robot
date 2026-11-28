/*
 * StairClimberBT
 * Firmware for the tri-lobe wheel stair-climbing robot
 * ------------------------------------------------------------------
 * Board     : Arduino Uno (ATmega328P)
 * Driver    : L298N dual H-bridge - channel A = left wheel, B = right wheel
 * Radio     : HC-05 Bluetooth serial module, 9600 baud, on SoftwareSerial
 * Phone app : any "Arduino Bluetooth RC Car" style controller
 *
 * Protocol - one ASCII character per command
 *   F  forward / climb        B  reverse
 *   L  spin left on the spot  R  spin right on the spot
 *   S  stop                   0..9  speed level, q  full speed
 *   Anything else (lights, horn, ...) is ignored.
 *   A speed key only stores the new speed; the motors use it from the
 *   next direction command.
 *
 * Wiring (Uno pin -> module)
 *   D2  <- HC-05 TXD               D3  -> HC-05 RXD via 1k/2k divider
 *   D9  -> L298N ENA (left PWM)    D8  -> IN1    D7  -> IN2
 *   D10 -> L298N ENB (right PWM)   D12 -> IN3    D11 -> IN4
 *   Remove the ENA/ENB jumpers on the L298N board and share GND between
 *   the battery, the L298N and the Uno.
 *
 * Reorganised from the Group 17 reference sketch
 * (github.com/sudarshanasane/stairclimber). Pins, commands, speed table
 * and the 1 s fail-safe are unchanged. If the robot runs different code,
 * replace this file with the sketch that is actually flashed.
 */

#include <SoftwareSerial.h>

// ---------------------------------------------------------------- pins
const uint8_t PIN_BT_RX = 2;  // Uno receives here  (HC-05 TXD)
const uint8_t PIN_BT_TX = 3;  // Uno transmits here (HC-05 RXD, through divider)

struct MotorChannel {
  uint8_t enablePin;   // PWM speed     (ENA / ENB)
  uint8_t forwardPin;  // direction A   (IN1 / IN3)
  uint8_t reversePin;  // direction B   (IN2 / IN4)
};

const MotorChannel LEFT_WHEEL  = {9, 8, 7};    // ENA, IN1, IN2
const MotorChannel RIGHT_WHEEL = {10, 12, 11}; // ENB, IN3, IN4

// -------------------------------------------------------------- tuning
const long SERIAL_BAUD = 9600;               // USB monitor and HC-05 default
const unsigned long LINK_TIMEOUT_MS = 1000;  // stop when the phone goes quiet
const int START_PWM = 200;        // power-on drive speed (climbing needs torque)
const int LEVEL_0_PWM = 100;      // speed key '0' - lower than this stalls on a step
const int LEVEL_9_PWM = 235;      // speed key '9'
const int FULL_PWM = 255;         // speed key 'q'
const int SPIN_PERCENT = 70;      // spin-turn speed as % of drive speed

// --------------------------------------------------------------- state
SoftwareSerial btLink(PIN_BT_RX, PIN_BT_TX);

int drivePwm = START_PWM;
unsigned long lastCommandAt = 0;

// ---------------------------------------------------------- motor layer
// power: -255 (full reverse) ... 0 (stop) ... +255 (full forward)
void applyPower(const MotorChannel &wheel, int power) {
  digitalWrite(wheel.forwardPin, power > 0 ? HIGH : LOW);
  digitalWrite(wheel.reversePin, power < 0 ? HIGH : LOW);
  analogWrite(wheel.enablePin, power < 0 ? -power : power);
}

void setWheels(int leftPower, int rightPower) {
  applyPower(LEFT_WHEEL, leftPower);
  applyPower(RIGHT_WHEEL, rightPower);
}

int spinPwm() {
  return drivePwm * SPIN_PERCENT / 100;
}

// -------------------------------------------------------- command layer
bool isSpeedLevel(char command) {
  return command >= '0' && command <= '9';
}

void runCommand(char command) {
  if (isSpeedLevel(command)) {
    drivePwm = map(command - '0', 0, 9, LEVEL_0_PWM, LEVEL_9_PWM);
    return;
  }

  switch (command) {
    case 'F': setWheels(drivePwm, drivePwm);      break;
    case 'B': setWheels(-drivePwm, -drivePwm);    break;
    case 'L': setWheels(-spinPwm(), spinPwm());   break;
    case 'R': setWheels(spinPwm(), -spinPwm());   break;
    case 'S': setWheels(0, 0);                    break;
    case 'q': drivePwm = FULL_PWM;                break;
    default:                                      break;
  }
}

// ------------------------------------------------------------ lifecycle
void setup() {
  const uint8_t motorPins[] = {
    LEFT_WHEEL.enablePin,  LEFT_WHEEL.forwardPin,  LEFT_WHEEL.reversePin,
    RIGHT_WHEEL.enablePin, RIGHT_WHEEL.forwardPin, RIGHT_WHEEL.reversePin
  };
  for (size_t i = 0; i < sizeof(motorPins); i++) {
    pinMode(motorPins[i], OUTPUT);
  }
  setWheels(0, 0);

  Serial.begin(SERIAL_BAUD);
  btLink.begin(SERIAL_BAUD);
  Serial.println("StairClimberBT ready - pair the phone and send F/B/L/R/S");
}

void loop() {
  if (btLink.available()) {
    char command = btLink.read();
    lastCommandAt = millis();
    Serial.print("Command: ");
    Serial.println(command);
    runCommand(command);
  }

  // Fail-safe: no command for LINK_TIMEOUT_MS -> both wheels stop.
  if (millis() - lastCommandAt > LINK_TIMEOUT_MS) {
    setWheels(0, 0);
  }
}
