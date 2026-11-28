# How the tri-lobe wheel climbs

The climbing comes from the wheel's outline: three hooked lobes around the hub, cut
from MDF, one gear motor per wheel.

1. **Roll.** On a flat floor the wheel tips from one lobe to the next, so the axle bobs up and down as it moves.
2. **Hook.** A lobe reaches the step. Its concave edge seats over the nose instead of skidding off.
3. **Vault.** The motor keeps turning. The wheel swings about the hooked lobe and lifts the axle, and with it the front of the robot.
4. **Land.** The next lobe touches down on the tread. The spine drags the rear wheels up behind, and the cycle repeats on the next step.

## Steering

The left and right wheels have separate motors on separate L298N channels. Both
forward means drive or climb; opposite directions spin the robot on the spot
(differential steering). Spin turns run at 70 % of the stored drive speed.

## Stability

The long aluminium spine and the two rear wheels keep the centre of gravity ahead of
the rear contact point, so the robot does not flip backwards while a wheel is vaulting.
Test on stairs with a spotter standing below the robot.

## The simulator on the website

The "How it climbs" page animates an idealised version of this cycle: only the lobe
tips touch the stairs, they never slip, and treads are drawn 1.65 × the riser height.
It shows the sequence of pivots, not the real limits. The highest step the robot can
take, and the wheel span, are still to be measured.
