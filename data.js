/* ============================================================
   data.js — THE ONE FILE YOU EDIT TO CHANGE CONTENT.
   Every page reads from window.SITE below. Add / remove / reorder
   items in these lists and the pages rebuild themselves.

   Hello! This is a testing message. I'm adding this to test commits, or something. I don't know what I'm doing, but I hope it works.
   Number of pushes by just updating this file: 3
   This is stupid.
   ============================================================ */
window.SITE = {

  profile: {
    name: "Sandeep Shenoy",
    email: "sandeepshenoy09@gmail.com",
    tagline: ["Art.", "Code.", "Craft."],
    intro: "I'm Sandeep Shenoy, a developer and artist who thrives where clean code meets bold, expressive visual design."
  },

  sections: [
    { key: "projects", title: "Projects", blurb: "Websites, games & products I've built.", href: "/projects/?v=b2aed42a52" },
    { key: "gallery",  title: "Gallery",  blurb: "A hall for my personal favorite art pieces.",        href: "/gallery/"  },
    { key: "theater",  title: "Theater",  blurb: "Watch my creations come to life.",     href: "/theater/"  },
    { key: "toolkit",  title: "Toolkit",  blurb: "Free tools I made and actually use.",     href: "/toolkit/"  }
  ],

  projects: [
    {
      title: "Particle Life",
      blurb: "Dot-based simulation",
      role: "HTML + CSS + JS",
      href: "/projects/particles/?v=0d1e5212a4",
      thumb: "/images/thumbnails/particle.png?v=7217b3649a",
      accent: "#6d5cff",
      date: "2026-07-25",
      tags: ["Emergence", "Simulation"]
    },
    {
      title: "Rouse SciOly Site",
      blurb: "Team-tailored site",
      role: "HTML + CSS + JS",
      href: "https://rousescioly.github.io/",
      thumb: "/images/thumbnails/scioly.png?v=03113bfbba",
      accent: "#2b6cff",
      date: "2025-12-25",
      tags: ["UI/UX Design", "Modern"]
    },
    {
      title: "Cud",
      blurb: "Transformer model built within the restrictions of block-coding",
      role: "Scratch",
      href: "https://scratch.mit.edu/projects/1362191743/",
      thumb: "/images/thumbnails/cud.png?v=07676e8ff5",
      accent: "#e7b53a",
      date: "2026-06-05",
      tags: ["Limitations", "Block Coding"]
    },
    {
      title: "Vestige",
      blurb: "Never miss another gaming moment",
      role: "Swift",
      href: "https://github.com/sandeepwastaken/vestige",
      thumb: "/images/thumbnails/vestige.png?v=72db3fc7ee",
      accent: "#12303a",
      date: "2026-07-24",
      tags: ["Gaming", "Clipping"]
    },
    {
      title: "Earth",
      blurb: "Shader-based 3D Globe with realistic lighting",
      role: "ThreeJS",
      href: "/projects/earth/?v=12c3c216f1",
      thumb: "/images/thumbnails/earth.webp?v=04f0502109",
      accent: "#12303a",
      date: "2026-07-31",
      tags: ["Realistic", "Simulation"]
    },
    {
      title: "Orbitarium",
      blurb: "Real-sky observatory & telescope",
      role: "WebGL + Aladin Lite",
      href: "/projects/orbitarium/?v=cafde7bd48",
      thumb: "/images/thumbnails/orbitarium.webp?v=ff05ef641e",
      accent: "#0b1424",
      date: "2026-11-04",
      tags: ["Astronomy", "Real data"]
    },
    {
      title: "Generative Series",
      blurb: "Code-driven art",
      role: "Personal · WebGL",
      href: "/gallery/",
      thumb: "",
      accent: "#12303a",
      date: "2024-08-24",
      tags: ["Creative", "WebGL"]
    },
    {
      title: "Generative Series",
      blurb: "Code-driven art",
      role: "Personal · WebGL",
      href: "/gallery/",
      thumb: "",
      accent: "#12303a",
      date: "2024-08-24",
      tags: ["Creative", "WebGL"]
    },
  ],

  gallery: [
    { title: "Mr. Parrot",  src: "/art/parrot.png?v=842c6f41e0", preview: "/art/parrot-preview.webp?v=f770744055",  year: "2026", medium: "Colored Pencils" },
    { title: "Hopeful",  src: "/art/hopeful.webp?v=f802e7b759",  year: "2023", medium: "Adobe Illustrator" },
    { title: "Colorful Mandala",  src: "/art/mandala.webp?v=2d163248d8",  year: "2024", medium: "Colored Pencils, Pen" },
    { title: "Emerald Beetle",  src: "/art/beetle.webp?v=d85ec24578",  year: "2025", medium: "Cardboard, Markers, Pen, Paper" },
    { title: "Art Portfolio",  src: "/art/portfolio.webp?v=0c6da09636",  year: "2024", medium: "Colored Pencils, Pen, Markers" },
    { title: "Riptide Shirt Design",  src: "/art/riptideshirt.png?v=ebff01de95",  year: "2026", medium: "Adobe Photoshop" }
  ],

  theater: [
    { youtube: "https://www.youtube.com/watch?v=314htZNimxM", title: "The Backrooms - Recreation", year: "2026", blurb: "" },
    { youtube: "https://www.youtube.com/watch?v=yo4cjBPYL4U", title: "The Backrooms - Beetroot", year: "2026", blurb: "" }
  ],

  tools: [
    { id: "pdf", title: "Organize PDFs", desc: "Merge documents, reorder, rotate or remove pages." },
    { id: "split", title: "Split & extract", desc: "Save a page range or split a PDF into separate files." },
    { id: "render", title: "PDF to images", desc: "Export pages as PNGs or JPEGs, or extract text." },
    { id: "image", title: "Convert images", desc: "Convert WebP to GIF, resize photos or compress a batch." },
    { id: "book", title: "Images to PDF", desc: "Combine photos and scans into a single document." },
    { id: "colors", title: "Color picker", desc: "Sample a pixel and copy its HEX or RGB value." },
    { id: "text", title: "Word count", desc: "Check character count, words and reading time." },
    { id: "json", title: "JSON formatter", desc: "Validate, indent and minify JSON." },
    { id: "zip", title: "Create ZIP", desc: "Pack any collection of files into one archive." }
  ]
};
