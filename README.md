# Sandeep Shenoy Portfolio

![Portfolio preview](images/thumb.png)

This is my personal portfolio website. It shows my work in web design, coding, art, interactive projects, and small tools.

## What Is Inside

- `index.html` is the main homepage.
- `css/` has the styles for the site.
- `js/` has the scripts that control animations and page behavior.
- `projects/` has separate project pages and demos.
- `gallery/`, `art/`, `resume/`, and `theater/` hold other parts of the site.
- `toolkit/` holds the file tools. Categories and their tools are listed in `data.js`; `toolkit.js` says what each one accepts and saves, `convert.js` handles PDFs and images, and `formats.js` reads and writes documents, spreadsheets, subtitles and audio. Everything runs in the browser.
- `api/` and some project folders include PHP files for server features.

## How To Run It

For a static preview at http://127.0.0.1:8791/ with fresh HTML, scripts and styles on each visit, run `python3 .tools/preview.py` with Python 3.9 or newer.

Use a local HTTP server for ES modules and workers. The gallery and theater generate their rooms with Three.js. The theater plays a local file with Open video; YouTube cassettes appear when `data.js` lists any. When WebGL is missing or slow, the logo, gallery and theater switch to lighter versions (`js/pace.js`). Add `?pace=0`, `1` or `2` to a page to force a level.

For PHP features, run the site with a local PHP server:

```sh
php -S 127.0.0.1:8000 -t .
```

Then open:

```text
http://127.0.0.1:8000
```

## Environment Variables

Some server features use the OpenAI API. They need a `.env` file on the server with this value:

```text
OPENAI_API_KEY=your_key_here
```

The real `.env` file should not be committed to GitHub. Use `.env.example` as the safe example file.

## Safety Notes

This repo is set up so private runtime files are ignored by Git, including real environment files, access token balances, password files, logs, and rate-limit data.

If you clone this repo, add your own `.env` file on the server before using the PHP features that call OpenAI.

## Browser dependencies

The site serves Three.js 0.165.0 and its addons from `js/vendor/three/`. The toolkit uses pdf-lib 1.17.1, PDF.js 6.5.438, gifenc 1.0.3 and fflate 0.8.2 from `toolkit/vendor/`. License files accompany the libraries. PDF.js browser modules use a `.js` extension for static hosting. Animated GIF conversion uses the browser’s ImageDecoder API.

## License

This is a personal portfolio project. Please do not reuse private content, branding, or personal files without permission.
