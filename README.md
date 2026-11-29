# Fuji Serenity: a Claude theme

A calm white and dark-blue theme for the Claude desktop and mobile apps, with a living
Mount Fuji scene behind the chat that follows the season in Japan:

- **Spring** (Mar–May): cherry blossom, pink light, heavy snow on Fuji
- **Summer** (Jun–Aug): green maple leaves, uneven patches of snow near the summit
- **Autumn** (Sep–Nov): red and orange maple, golden cloud, snow to about 45%
- **Winter** (Dec–Feb): bare snowy branches, light snowfall, deep snow on Fuji

Swans glide from the sides of the lake to the middle and back, birds cross the sky now and then, and leaves or petals drift
down at the sides. Motion is slow and the middle of the screen stays calm so text is easy
to read. With reduced motion turned on, the scene stays still.

Claude's replies sit on a see-through "liquid glass" card, so the scene shows through
while the words stay clear. Your own messages keep the app's normal bubble.

## Play

- **Tap the scene:** in the desktop app, click anywhere on the Fuji background and a little
  burst of a few things that belong to the season drifts out from where you clicked, then fades
  within about a second:
  - **Spring:** sakura petals, sakura flowers and sakura mochi
  - **Summer:** watermelon, goldfish and uchiwa fans
  - **Autumn:** red maple leaves, ginkgo leaves, persimmons and chestnuts
  - **Winter:** mikan, snowmen, daruma and red camellias

  Now and then a nigiri, a little torii gate or a kimono dyed in the season's colours
  turns up too. Every colour leans slightly towards the theme's soft blue-white, so a
  burst always looks like one family. The mix changes with every tap. The scene keeps moving the whole time; the burst is
  drawn on top of it.
- **Fuji garden panel:** a small panel with things drifting down in the season (sakura
  petals, green leaves, maple leaves or snow) and **Sakura**, **Sushi**, **Kimono** and
  **Surprise me** buttons, each setting off its own burst of sakura, sushi, onigiri, kimono, paper fans, lanterns, a daruma or a torii gate. On desktop it opens beside the
  chat by itself; anywhere, type `/fuji-garden` to open it. The phone app doesn't place
  panels beside the chat, so there it opens only with `/fuji-garden`.

## Install

No GitHub account or login is needed.

At the prompt of a Claude Code terminal session:

```
/plugin install fuji-serenity --marketplace piggy1831/fuji-claude-theme
```

From a shell:

```
claude plugin install fuji-serenity --marketplace piggy1831/fuji-claude-theme
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with
`piggy1831/fuji-claude-theme`, then Add plugin.

The theme draws in the desktop and mobile apps, not in the terminal.

To update later:

```
claude plugin marketplace update fuji-claude-theme
claude plugin update fuji-serenity@fuji-claude-theme
```

## What it can access

Nothing beyond drawing the theme. It sets the theme's colours and background scene when a
session starts, reads the clock to pick the season, and may show a short status line. It
makes no network requests and reads no files.
