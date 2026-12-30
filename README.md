# Student Portal Online

University portal with Face ID sign in, online exams, exam centre, results, attendance, fees and notices. It has separate pages for students, staff and the admin. This is a student demo project, not the official website of the University of Haripur. The people and records are made up.

| Part | Folder | What it does |
|---|---|---|
| Oracle and PL/SQL | `database/` | Tables, and the package `portal` that checks every change |
| Python and Flask | `backend/` | Sign in, sessions, Face ID match, and each person's own data |
| Node.js | `node/` | Gives out the pages, passes `/api` to Flask, sends live updates |
| React and JavaScript | `frontend/` | All pages |

## Run it on a computer

1. Install Docker.
2. Set two secrets of your own: `DB_PASSWORD` and `SECRET_KEY` (a long random text).
3. Run `docker compose up -d --build`.
4. Load the data once: `docker compose exec flask python setup_db.py`. To use your own copy of the records, put `seed.json` in `backend/` and add its name to the command.
5. Open http://localhost:8080

New passwords are random. `python seed.py seed.json` writes the data with the passwords, so keep that file private. It is in `.gitignore`.

## The GitHub Pages version

GitHub Pages cannot run Flask or Oracle. There, each person has one file in `vault/`, encrypted with AES-256 and a key made from that person's password. Changes made on the site stay in that browser. For real use, run the server version.

## Safety

- Passwords are stored as PBKDF2 hashes with a different salt for each person. Five wrong tries lock the account for 10 minutes (server version).
- Flask reads a student's rows by the ID in the session, never by an ID from the browser.
- Face ID saves 128 numbers, not a picture. The head turn stops a simple photo, but not every trick, so keep a teacher in important exams.
- Exam answers are checked inside PL/SQL (server version).
