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

## Build a backup from a text manifest and songs

For people or agents creating quizzes outside the browser, use a UTF-8 JSON manifest and a folder of audio files. The included builder uses only the Python 3 standard library. The manifest is an input format for the builder; it is not the same as the browser's **Export JSON** format.

A typical folder looks like this:

```text
my-quiz/
  quiz.json
  songs/
    opening.mp3
    waiting.mp3
```

`quiz.json` example:

```json
{
  "categories": [
    {
      "name": "History",
      "type": "trivia",
      "items": [
        { "question": "What is the capital of France?", "answer": "Paris" }
      ]
    },
    {
      "name": "Music",
      "type": "music",
      "description": "Guess the song",
      "items": [
        {
          "title": "Opening theme",
          "artist": "Example artist",
          "answer": "Opening theme",
          "fileId": "song-opening",
          "start": 0,
          "end": null
        }
      ]
    }
  ],
  "files": [
    { "id": "song-opening", "path": "songs/opening.mp3" },
    { "id": "waiting-1", "path": "songs/waiting.mp3" }
  ],
  "parameters": {
    "waitingMusic": {
      "songs": [{ "fileId": "waiting-1", "fileName": "waiting.mp3" }],
      "volume": 0.5,
      "loop": true
    },
    "fadeOut": { "enabled": true, "duration": 800 }
  }
}
```

- `categories` contains trivia and music categories. Trivia items need `question` and `answer`. Music items use `title`, optional `artist` and `answer`, `fileId`, `fileName`, `start`, and `end` (seconds; `null` means the end of the track).
- `files` maps each source `id` to an audio path relative to `quiz.json`. A music item's `fileId` and a waiting-music song's `fileId` must match one of these IDs. `files[].type` is optional; the builder guesses the MIME type.
- Category and item `id` values are optional; the builder generates them. Music `fileName`, `start`, and `end` may also be omitted and will be defaulted. IDs in the finished backup are harmless because importing creates fresh IDs and never replaces existing categories.
- `parameters` is optional. It supports the waiting-music playlist and fade-out settings shown above. Free-form Markdown is not parsed by the builder; convert notes to this manifest first.

Build the backup with:

```sh
python3 tools/build_quizzaiolo.py path/to/my-quiz/quiz.json path/to/my-quiz.quizzaiolo
```

Then open Quizzaiolo, click **Import backup** (not **Import JSON**), and select the resulting `.quizzaiolo` file. The backup includes the categories, parameters, and audio. Import adds new categories; waiting music is applied only when none is currently configured. Teams and scores are not included.

### Backup binary layout

The builder writes the same format as **Export backup**:

1. Bytes `0..7`: ASCII `QUIZZ001`.
2. Bytes `8..11`: a 32-bit little-endian unsigned integer containing the UTF-8 JSON header length in bytes.
3. The JSON header: `{ "categories": ..., "parameters": ..., "files": [{ "id", "type", "size" }] }`. `parameters` may be absent in older backups.
4. The raw audio bytes in the same order as `files`. Each file's `size` is its exact byte length; there is no compression or footer.

## Test it

```sh
npm test
```

## Credits

[Web Awesome](https://webawesome.com) (MIT) and [Font Awesome Free](https://fontawesome.com) icons (CC BY 4.0), both in `vendor/`.
