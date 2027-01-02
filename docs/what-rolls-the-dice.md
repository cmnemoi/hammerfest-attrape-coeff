# What rolls the dice

The game has one generator of random numbers. Each event below makes it roll. We measured all of them in the real game played by Ruffle, at 40 frames per second, in levels 2 to 8.

We checked levels 2 to 5 in Flash Player 32 too. It has the same dice. The entries, the letters, the stars and the deaths roll them as many times.

## Without details and without shaking

| Event | Rolls |
|---|---|
| Entry in a level | 5, and 2 per enemy |
| A letter falls, every 10 seconds | 3 |
| The effect object, from the 8th to the 16th second | 1 or 5 per frame, about 640 in all |
| The points object | 0 |
| A white bomb explodes | 1 |
| A blue bomb explodes, after the blue ray of level 6 | 0 |
| A bomb lifts an enemy that it freezes | 0 |
| A frozen enemy lands on a platform, even the one it stood on | 1 |
| A frozen enemy hits a wall, or the side of a platform | 0 |
| A frozen enemy kills another one | 1 |
| An enemy dies at the bottom of the level | 50, even without shaking |
| Igor stands still for 8 seconds | 1 |
| Igor falls out of a level that is not clear | 1 |
| The fireball arrives | 0 |
| Igor dies while the fireball is there | 159, or 4 more or less per frame when the computer is slow |
| Igor walks or jumps | 0 |
| A cherry or an orange | 0 |
| An apple | at least 1 per frame |

Once a level is clear, no letter falls any more. Only bombs roll the dice then.

With two bombs at once, 30 of them explode in 25 seconds. The quest "Les constellations" gives the second bomb. Without it, a bomb takes about 1.6 seconds, from its fuse of 1.4 seconds. The tool counts on 1 and 1.7 seconds, because a person is a little slower than a robot.

With the black lamp, Igor throws 6 bombs at once, or 5 without this quest. A robot then exploded 27 of them in 10 seconds, and each one still rolled the dice once. The tool counts on 0.5 seconds. Igor keeps the lamp from a level to the next one, and loses it when he dies.

## What a flight rolls

With the lamp, Igor can stay in the air: each bomb that he throws there lifts him, and each explosion throws him up. A robot threw a bomb, went right for 12 frames, threw a bomb, went left for 12 frames, and so on.

- From a high platform of levels 3 to 6, it was above the screen after 3 to 9 seconds.
- It stayed there for 110 seconds in level 4, until we stopped it. The fireball never touched Igor: the game only looks for what touches him inside the level.
- 340 bombs exploded in these 110 seconds, and each one rolled the dice once. Nothing else did.
- In a whole game, it took off 33 seconds after it came in level 5, stayed above the screen for 371 seconds and exploded 1,145 bombs. It only died once it stopped. The object of its plan then appeared in level 7.

The tool counts on 0.35 seconds for each bomb. It expects about 1 mistake for 100 bombs, and it plans a level after the flight to find the dice again.

Igor takes the lamp at any time among its stars, so nobody knows how many times they rolled the dice. After three letters, several states are still possible, less than 700 rolls apart. It asks for a fourth letter when the likeliest state has less than 60 chances out of 100. It does not wait for more by itself: the fireball would come before the flight. It then chooses the number of bombs that leads near the object from most of these states. In simulated games, where the player miscounted the bombs of the flight by about 1 %, 96 plans with a flight out of 100 then gave the object. They were 88 before the fourth letter: most of the others took off from the wrong place.

## When the count is wrong

A player can forget a death, a letter or a fight. The tool gives 1 chance out of 10 to that. It then looks at each place up to 1,500 rolls before or after the one that the count gives, and keeps those that fit what the player sees.

In simulated games where 90 to 300 rolls were forgotten, the objects of the next level gave the right place 96 times out of 100. In the same level, five letters were enough on average. When nothing fits, the tool starts a new search.

Only the last fight before the object has no letter to correct it. We simulated games where the player counted this fight wrong by one bomb:

| Last fights counted wrong | Games that gave the promised object |
| --- | --- |
| None | 26 out of 30 |
| 15 out of 100 | 20 out of 30 |
| 30 out of 100 | 16 out of 32 |

## When nobody has to count

A letter falls on one place out of the whole level, so it tells where the dice are, even after a fight that nobody counted. But no letter falls once the level is clear: a mistake about the last enemy can only be corrected in the next level. That is too late when the object is there.

Once the tool knows the dice, it asks for an exact count for the last enemy before the object or the black lamp, and in level 6. It asks for none in the other fights. Before it, each fight can roll the dice 1 to 22 times, and 50 more for the death.

## What a frozen enemy rolls

A bomb lifts the enemy that it freezes by 8 pixels, for 9 frames. What happens next makes the difference. We counted the rolls frame by frame in level 2:

- The enemy comes back on its platform, slides, then falls out of the level: 1 for the bomb, 1 for the platform and 50 for the death, so 52.
- The enemy flies over the edge before it comes back: 1 and 50, so 51. A bomb close to it can throw it 7 tiles away in these 9 frames.

## What a death changes

We let the fireball kill Igor in levels 2 to 6 of the real game, eight times. Each death rolled the dice 159 times in 40 frames. The fireball then starts its minute again. The letters keep their rhythm of 10 seconds, as long as an enemy is alive. Each one stays 8 seconds, so there is none on the screen for 2 seconds before the next one. No object comes back.

## How fast the fireball is

The fireball comes after 60 seconds with 3 lives or fewer, and each other life makes it 5 % faster: after 52 seconds with 6. The game looks at the lives again at each death and at each new level. It starts at 2.5 pixels per frame, and gains 0.125 every 4 seconds. Igor walks at 4.3, so it is as fast as he is after 58 seconds. It turns faster and faster too.

At 30 frames per second, an enemy that dies rolls 110 times instead of 50.

## With the other options

| Event | Rolls |
|---|---|
| A bomb explodes, with shaking | 55 |
| A bomb explodes, with details | 20, and more if Igor or an enemy falls |

## What an entry draws

The rolls of an entry come in this order:

1. The letter, among 50: C, R and A have 10 chances, Y has 6, S and T have 5, L has 4
2. The place of the effect object
3. The effect object
4. The place of the points object
5. The points object
6. For each enemy, its direction, then its target

An object of coefficient 1 has 2000 chances in the draw, 2 has 1000, 3 has 300, 4 has 100, 5 has 10 and 6 has 1. The quests of the player decide which objects are in the draw. Most quests add some. Others take some away: the signs of the zodiac leave the draw once "Les constellations" is done.

For an account with each quest done, one entry in 861 gives an effect of coefficient 5, and one in 15,068 gives an effect of coefficient 6.

## How many different letters a level has

A level has as many different letters as the most enemies that one bomb killed in the level before, according to [Hamm4all](https://hamm4all.net/rules/letters). When each bomb kills one enemy, all the letters of the next level are the same.

A frozen enemy that slides into another one kills it with the same bomb. Both deaths then count for one bomb. We checked in the real game what it changes:

- The entry of the next level draws two different letters before the objects: one more roll, and another one each time the game draws the same letter again. Each letter that falls still rolls the dice 3 times.
- The screen shakes once when both enemies die together. The two deaths roll the dice 58 to 100 times, by steps of 4.

The tool knows this, so it keeps the seed when the player says that both enemies died of the same bomb.

## Where a letter lands

The first roll is a row among 25, the second a column among 20. The letter then goes down to the first platform, and comes back from the top if there is none.

## The levels where we can count

Only these levels have no other enemy than cherries and oranges: 2, 3, 4, 5, 6, 10, 14, 16, 64 and 75. Levels 14 and 75 also have teleporters, which we did not measure.

## Why six letters in level 2

Two letters and the objects leave 20,000 to 200,000 states of the dice. Each new letter leaves about ten times fewer. We played 32 simulated games with the real search, and with one click out of four beside the letter:

| Letters in level 2 | Games where the tool was sure in level 2 |
| --- | --- |
| 2 | 0 out of 32 |
| 5 | 11 out of 32 |
| 6 | 30 out of 32 |

With six letters, 22 games out of 32 then gave the precise object that the player had chosen, against 19 with two.
