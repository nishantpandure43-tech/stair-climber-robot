# Stair Climber · tri-lobe wheel robot

A phone-controlled robot that climbs steps on two laser-cut, hooked tri-lobe wheels.
Arduino Uno · L298N driver · HC-05 Bluetooth · 2 × geared DC motors.

**Live site:** https://nishantpandure43-tech.github.io/stair-climber-robot/

![Stair Climber prototype, front view](docs/images/robot-front.jpg)

## How it works

Each wheel is a flat MDF plate with three hooked lobes. When a lobe meets a step it
seats over the nose and becomes a pivot; the motor keeps turning, so the whole wheel
vaults over the edge and the next lobe lands on the tread. One gear motor per wheel
gives both climbing and spin-on-the-spot steering. A long aluminium spine with two
rear wheels keeps the robot from flipping backwards. More in
[`hardware/how-it-climbs.md`](hardware/how-it-climbs.md).

## Repository layout

| Path | Contents |
|---|---|
| `docs/` | Documentation website served by GitHub Pages: climbing simulator, build log, system map, drive console, firmware viewer |
| `docs/poster/` | Project poster: HTML source, print-ready PDF (36 × 24 in) and preview image |
| `arduino/StairClimberBT/` | Arduino sketch for the Uno |
| `hardware/parts-list.md` | Parts and quantities |
| `hardware/wiring.md` | Pin map and wiring checks |
| `hardware/how-it-climbs.md` | The tri-lobe climbing cycle, steering and stability |

## Quick start

1. Open `arduino/StairClimberBT/StairClimberBT.ino` in the Arduino IDE and choose **Arduino Uno**.
2. Check that the pin constants at the top match your wiring ([`hardware/wiring.md`](hardware/wiring.md)).
3. Upload. The HC-05 is on D2/D3, so it can stay connected while uploading.
4. Switch the robot on and pair the phone with the HC-05 (PIN `1234` or `0000`).
5. Drive from any "Arduino Bluetooth RC Car" style app.

| Key | Action |
|---|---|
| `F` / `B` | Forward (climb) / reverse |
| `L` / `R` | Spin left / right at 70 % of the stored speed |
| `S` | Stop |
| `0`–`9` | Store speed level, PWM 100 … 235 |
| `q` | Store full speed, PWM 255 |

Speed keys only store the speed; it is applied with the next direction command.
The sketch stops both wheels when no command has arrived for more than 1 s.

## Poster

![Stair Climber project poster](docs/poster/poster-preview.jpg)

- Print-ready PDF, 36 × 24 in landscape: [`docs/poster/StairClimber_Poster_Group23.pdf`](docs/poster/StairClimber_Poster_Group23.pdf)
- Source: [`docs/poster/index.html`](docs/poster/index.html), also viewable on the site. After editing it, regenerate the PDF from the repository root with the site served locally (see below):

  ```
  chrome --headless=new --no-pdf-header-footer --print-to-pdf=docs/poster/StairClimber_Poster_Group23.pdf "http://localhost:8000/docs/poster/index.html?bare"
  ```

## Status

Prototype built and driving over Bluetooth. Stair trials and motor-speed tuning are in
progress; the highest step, payload and battery life are still to be measured.

## Preview the site locally

From the repository root:

```
python -m http.server 8000
```

then open http://localhost:8000/docs/ in a browser.

## Team and credits

- **Group 23 · Makerspace.** Team members and project guide: to be added.
- Documentation site redesigned and maintained by Nishant Pandure ([@nishantpandure43-tech](https://github.com/nishantpandure43-tech)).
- The photographs, CAD screenshots and reference firmware come from the Group 23 Stair Climber project, first documented by [@sudarshanasane](https://github.com/sudarshanasane) at https://sudarshanasane.github.io/stairclimber/.
