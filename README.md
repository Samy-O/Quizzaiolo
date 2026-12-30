# Quizzaiolo

A quiz night assistant for the host. Prepare trivia and music categories, then run the quiz: read the questions, play the clips and keep the scores.

It is a static web app with no build step. Quizzes and audio files stay in your browser, and it works offline.

## Run it

```sh
python3 -m http.server 8002 --bind 127.0.0.1
```

Then open http://localhost:8002.

## Use it

- **Prepare**: create categories. A trivia category holds questions and answers. A music category holds your own audio files and can have a description; new tracks start at 0 and play to the end by default, and you can choose different clip start and end times.
- **Play**: go through the quiz and give points to teams. Left and right arrows change question, and P plays or pauses the clip. Trivia answers and optional music answers are on screen, so keep it out of the players' sight.
- **Parameters**: choose one or more waiting-music songs, its volume and whether the playlist loops. Songs play in order; looping repeats the playlist. The hourglass button in **Play** starts or pauses it. Waiting music and quiz clips pause each other so they never overlap.
- **Fade out**: quiz clips, waiting music and track previews fade out over 800 ms by default. Under **Music playback** in **Parameters**, you can disable the fade or change its duration (up to 5 seconds).
- **Export / Import**: **Export backup** saves categories, the waiting-music playlist, playback settings and audio to one `.quizzaiolo` file. **Export JSON** saves readable category content, including music descriptions, without audio or parameters. Both imports add categories with new ids and never replace yours. A backup's waiting music is applied only when none is currently configured. Teams and scores are not exported. After a JSON import, edit each music track to reattach its audio file. Older single-song backups remain readable.

The data belongs to one browser and one address: clearing the site's data deletes it, so export quizzes you want to keep.

## JSON content format

JSON export is intended for reading, editing and moving quiz content. Internal ids, parameters and audio are omitted; `fileName` is kept so you can find the audio to reattach. Music categories can include an optional `description`, and music items can include an optional `answer`. Music `start` and `end` are seconds, and `end: null` means the end of the track.

```json
{
  "format": "quizzaiolo-content",
  "version": 1,
  "categories": [
    {
      "name": "History",
      "type": "trivia",
      "items": [{ "question": "Question?", "answer": "Answer" }]
    },
    {
      "name": "Music",
      "type": "music",
      "description": "Songs to guess",
      "items": [
        { "title": "Title", "artist": "Artist", "answer": "Optional answer", "fileName": "song.mp3", "start": 0, "end": null }
      ]
    }
  ]
}
```

## Test it

```sh
npm test
```

## Credits

[Web Awesome](https://webawesome.com) (MIT) and [Font Awesome Free](https://fontawesome.com) icons (CC BY 4.0), both in `vendor/`.
