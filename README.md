# Quizzaiolo

A quiz night assistant for the host. Prepare trivia and music categories, then run the quiz: read the questions, play the clips and keep the scores.

It is a static web app with no build step. Quizzes and audio files stay in your browser, and it works offline.

## Run it

```sh
python3 -m http.server 8002 --bind 127.0.0.1
```

Then open http://localhost:8002.

## Use it

- **Prepare**: create categories. A trivia category holds questions and answers. A music category holds your own audio files; for each track, choose where the clip starts and ends.
- **Play**: go through the quiz and give points to teams. Left and right arrows change question, and P plays or pauses the clip. The answers are on screen, so keep it out of the players' sight.
- **Export / Import**: save all categories and their audio to one `.quizzaiolo` file, as a backup or to move to another computer. Importing adds categories and never replaces yours. Teams and scores are not exported.

The data belongs to one browser and one address: clearing the site's data deletes it, so export quizzes you want to keep.

## Test it

```sh
npm test
```

## Credits

[Web Awesome](https://webawesome.com) (MIT) and [Font Awesome Free](https://fontawesome.com) icons (CC BY 4.0), both in `vendor/`.
