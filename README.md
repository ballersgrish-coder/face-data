# Student Profile Recognition System

A local, two-page student directory. Register student details with a webcam photo, then use the Check page to match a live face to a saved profile. Face detection and descriptor comparison run in the browser with face-api.js. Profiles, photos, and 128-number descriptors are saved to a local SQLite database.

## Requirements

- Node.js 18 or later and npm
- A webcam and a modern browser
- Internet access the first time the app loads, so face-api.js can fetch its model files from the face-api.js GitHub weights folder

## Install and run

From this folder, install dependencies once:

```sh
npm install
```

Open two terminals in this folder. Start the API/database backend in one:

```sh
npm run server
```

Start the Vite frontend in the other:

```sh
npm run dev
```

Open the local URL printed by Vite (normally `http://localhost:5173`). Browsers permit webcam access on localhost. The backend listens on `http://localhost:3001`; `PORT` can be set in a `.env` file (copy `.env.example` as a starting point; Node does not load `.env` automatically, so export/set `PORT` in the shell if changing the port).

## Using the app

1. On **Register**, enter a name, class/grade, and roll number.
2. Capture a clear, front-facing photo and choose **Save profile**. The app verifies that a face is visible before saving. Roll numbers must be unique within a class.
3. On **Check**, allow camera access and choose **Start scanning**. A match appears with the saved profile and a match score. Scans have a short cooldown to avoid repeated processing.
4. Delete a student from the directory using the trash button on their profile card.

The SQLite database file is created at `data/students.sqlite` the first time the backend starts. Back up this file to preserve profiles. Photos are stored in the database as base64 image data. SQLite runs through WebAssembly, so installing native C++ build tools is not required.

## Face model files

The app uses face-api.js Tiny Face Detector, 68-point landmarks, and face recognition models. Their manifest and weight shards are fetched at runtime from `https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights` and cached by the browser. If the files cannot be fetched, check the internet connection and reload. No paid service or external recognition API is used.

## Notes

- Use even lighting, keep one face centered, and avoid face coverings for the best results.
- The match cutoff is a Euclidean descriptor distance of `0.6`; the displayed match score is a relative score against this cutoff, not a calibrated probability.
- This is a local demo intended for a trusted machine. Anyone who can access its API can add or delete records; do not expose it to a public network without adding authentication and access controls.
- Face descriptors and photos are personal data. Use only with appropriate consent and keep the local database secure.
