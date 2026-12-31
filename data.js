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
    { key: "projects", title: "Projects", blurb: "Websites, games & products I've built.", href: "/projects/?v=721995623a" },
    { key: "gallery",  title: "Gallery",  blurb: "A hall for my personal favorite art pieces.",        href: "/gallery/"  },
    { key: "theater",  title: "Theater",  blurb: "Watch my creations come to life.",     href: "/theater/"  },
    { key: "toolkit",  title: "Toolkit",  blurb: "Free tools I made and actually use.",     href: "/toolkit/"  }
  ],

  projects: [
    {
      title: "Particle Life",
      blurb: "Dot-based simulation",
      role: "HTML + CSS + JS",
      href: "/projects/particles/?v=bf4dae228d",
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
      href: "https://scratch.mit.edu/projects/1386471146/",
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
      href: "/projects/earth/?v=7bb743292d",
      thumb: "/images/thumbnails/earth.webp?v=04f0502109",
      accent: "#12303a",
      date: "2026-07-31",
      tags: ["Realistic", "Simulation"]
    },
    {
      title: "Orbitarium",
      blurb: "Explore the universe, from planet surfaces to the cosmic web",
      role: "WebGL2 · Simulation",
      href: "/projects/orbitarium/?v=eac69f4b03",
      thumb: "/images/thumbnails/orbitarium.webp?v=eb0ab79c15",
      accent: "#0b1424",
      date: "2026-11-04",
      tags: ["Astronomy", "Real data"]
    },
    {
      title: "Runaway Growth",
      blurb: "Professional page for Satish Shenoy",
      role: "Modern · Dynamic",
      href: "https://runawaygrowth.com/",
      thumb: "/images/thumbnails/runawaygrowth.webp?v=09fadaaf7e",
      accent: "#ef4a28",
      date: "2026-12-25",
      tags: ["UI/UX Design", "Professional"]
    },
    {
      title: "Bridge",
      blurb: "Give people with impairments a way to communicate",
      role: "Medical · Assistive",
      href: "/bridge/",
      thumb: "/images/thumbnails/bridge.png?v=fe6709f46d",
      accent: "#12303a",
      date: "2026-10-20",
      tags: ["Real World Applications", "Mobile Development"]
    },
    {
      title: "Lambda",
      blurb: "Build lambda calculus and watch it run",
      role: "Canvas · Editor",
      href: "/projects/lambda/?v=a8dc5794f9",
      thumb: "/images/thumbnails/lambda.webp?v=20f93f02f4",
      accent: "#0a1a2e",
      date: "2026-12-31",
      tags: ["Lambda Calculus", "Interactive Tutorial"]
    },
    {
      title: "Speak Smarter",
      blurb: "Prepare a speech and practice it out loud",
      role: "React · TypeScript",
      href: "https://speaksmarter.ai/",
      thumb: "/images/thumbnails/speaksmarter.webp?v=e4a5e39e73",
      accent: "#0a0a0a",
      date: "2026-12-30",
      tags: ["Public Speaking", "Practice Tools"]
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

  // Add { youtube: "<link>", title: "", year: "" } entries here and the
  // cassette shelf comes back by itself. Empty means no shelf.
  theater: []
};
