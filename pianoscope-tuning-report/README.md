# Pianoscope Tuning Report

A free web page for piano technicians who tune with the Pianoscope app. It reads the `.pianoscope` files
Pianoscope saves after each tuning and turns them into statistics. Add your files and it shows how long your
tunings really take with breaks left out, how many seconds you spend per note and per section, and how close
each note finished to Pianoscope's target. You can compare across pianos, makes and months, look into the
inharmonicity and tone of each piano, save any single tuning as a PDF or image, and make a one-page
client report PDF to send with your invoice.

Nothing is uploaded anywhere. It all runs in the browser, and the files stay on your own device
(saved in the browser's storage so they're still there next time).

**Use it free, no setup:** https://mattponio.com/pianoscope

**Download your own copy:** [pianoscope-tuning-report.zip](https://github.com/mattp456/sharing/raw/main/pianoscope-tuning-report/pianoscope-tuning-report.zip)

The download is for technicians who want their own copy, to host on their own website or to change.

## What it shows

**Across all tunings**
- Total time and active tuning time (gaps over 5 minutes count as breaks and are left out)
- Seconds per note, and time in the low, middle and high sections (equal thirds of the keyboard)
- Accuracy: average miss in cents and how many notes landed close to target, overall and by section
- Comparisons by grand vs upright, make, note-switching mode and month
- Inharmonicity growth in the treble and rise in the bass
- Tone brightness
- Your lean: where you tend to leave each note, sharp or flat, across all tunings
- Then vs now: your earliest tunings against your latest
- How far out pianos were when you arrived, by section and note by note (tunings where you started Pitch Raise)
- Pianos you've tuned more than once (matched by serial number), and drift by time of year
- A sortable table of every tuning

**For each tuning**
- Piano name, make, model, serial number and date
- Final pitch vs target for every note, and which notes missed and by how much
- Starting pitch and how far out each section was when you arrived (tunings where you started Pitch Raise)
- A timeline of when each note was tuned, with breaks marked
- Time spent on each note
- Inharmonicity per note, plus Pianoscope's smoothed curve: where the bass and treble lines meet,
  the rise toward A0 and the treble growth per octave
- Overtone strength for every note, brightness by section, and how closely each note's overtones
  match the inharmonicity curve
- Scale facts: wound strings, bass bridge break and treble struts (tunings where you started Pitch Raise)
- PDF and PNG export
- Client report (PDF): a one-page summary for the piano's owner, made in the browser. It shows how close the tuning
  finished and, when Pianoscope saved the starting pitches, how far out the piano was when you arrived, with a
  before/after chart. You can add your business name and contact lines to the top; they're saved in your browser only.

**For each piano** (tunings with the same serial number)
- Every visit side by side: time, accuracy, arrival, inharmonicity and stretch
- Drift between visits: where each note started compared with where you left it last time

## Limits

- Pianoscope saves only the last reading of each note, so you see where each note ended up, not every pass.
- Starting pitch is only recorded when you start Pitch Raise in Pianoscope. Tip: start Pitch Raise right after measuring inharmonicity;
  Pianoscope reuses those readings and only asks for the notes above C7, and the starting pitches then stay in the file.
- A tuning only counts as a pitch adjustment (brought up or down to pitch before fine tuning) if the Pitch Raise pass
  lasted at least 5 minutes, so starting Pitch Raise just to save the starting pitches and then ending it doesn't mark
  the tuning as one.
- Drift between visits needs a starting pitch on the later visit, so it fills in over time.
- If you tune a piano again in the same file, Pianoscope overwrites the earlier tuning. Keep a copy of the
  older file if you want both in the report.
- Piano type and make come from Pianoscope's make and model fields when filled in; otherwise they're guessed
  from the file name. Grand vs upright can be corrected by hand on each tuning page.
- iPhone Safari can't open folders from a web page, so there you select files. Chrome or Edge on a computer
  can pick a whole folder and re-check it later.

## Host your own copy

These are plain static files. There's nothing to build and no server code.

1. Download [pianoscope-tuning-report.zip](https://github.com/mattp456/sharing/raw/main/pianoscope-tuning-report/pianoscope-tuning-report.zip) and unzip it.
2. Upload every file and the `fonts` folder to a folder on your website, for example `yoursite.com/pianoscope/`.
3. Open that address. That's it.

You can also open it with GitHub Pages, Netlify or any static host. Opening `index.html` straight from your
computer's disk may not work in every browser, because browsers limit storage for local files; hosting it fixes that.

The credit line in `index.html` (footer) and `app.js` (`CREDIT`, printed on exported reports) can be changed or removed.

## Files

| File | What it is |
|---|---|
| `pianoscope-tuning-report.zip` | Everything below in one download |
| `index.html`, `app.js` | The page: adding files, the list of tunings, saving in the browser |
| `report.js` | The client report PDF |
| `analysis.js` | All the maths: active time, breaks, accuracy, inharmonicity, tone |
| `views.js`, `common.js` | Charts and tables for the Overview and each tuning |
| `style.css`, `theme.js` | Look and the light/dark switch |
| `d3.min.js`, `html2canvas.min.js`, `jspdf.umd.min.js` | Third-party libraries (see below) |

## Credits

Built by Ponio Piano Service. Not affiliated with Pianoscope.

Includes [D3](https://d3js.org) 7.9.0 (ISC license), [html2canvas](https://html2canvas.hertzen.com) 1.4.1 (MIT),
[jsPDF](https://github.com/parallax/jsPDF) 2.5.1 (MIT) and the DM Sans font (SIL Open Font License, see `fonts/OFL.txt`).

Free to use, copy and change, including in your own piano business, but not to sell or charge for. See `LICENSE`.
