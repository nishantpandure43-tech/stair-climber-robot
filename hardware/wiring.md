# Wiring

## Pin map (Arduino Uno)

| Uno pin | Signal | Goes to | Job |
|---|---|---|---|
| D2 | BT RX (SoftwareSerial) | HC-05 TXD | Receive commands |
| D3 | BT TX (SoftwareSerial) | HC-05 RXD through a 1 kΩ / 2 kΩ divider | Transmit (unused by the app) |
| D9 | ENA, PWM | L298N ENA | Left wheel speed |
| D8 | IN1 | L298N IN1 | Left wheel direction |
| D7 | IN2 | L298N IN2 | Left wheel direction |
| D10 | ENB, PWM | L298N ENB | Right wheel speed |
| D12 | IN3 | L298N IN3 | Right wheel direction |
| D11 | IN4 | L298N IN4 | Right wheel direction |
| 5V / GND | Supply | HC-05 VCC / GND | Module power |

Direction logic per wheel: forward pin HIGH and reverse pin LOW drives forward, the
opposite drives in reverse, both LOW stops. Speed is the PWM duty on ENA / ENB.

## Power

Battery pack → rocker switch → L298N motor supply. The Uno runs from the same pack;
the exact logic-supply route is still to be confirmed and documented.

## Checks before the first run

- Take the ENA/ENB jumpers off the L298N board. With them fitted, the enable pins are tied high and PWM cannot change the speed.
- Join the grounds: battery −, L298N GND and Arduino GND must be common.
- HC-05 RXD expects 3.3 V logic: D3 → 1 kΩ → RXD, and RXD → 2 kΩ → GND.
- If a wheel turns the wrong way, swap that motor's two leads at the L298N.
- The L298N is a bipolar driver and loses roughly 2–3 V at 1 A (L298 datasheet), so the motors see less than the battery voltage. Its heatsink gets hot on long climbs.
- Tie the jumper leads along the spine, clear of the rotating lobes.
