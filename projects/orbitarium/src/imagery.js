// Survey imagery: Aladin Lite v3 (CDS, LGPL-3.0) rendering HiPS sky surveys underneath the
// Orbitarium sky. Aladin's own UI and navigation are disabled; each frame we hand it our camera
// (J2000 centre, horizontal field, and the rotation that puts the zenith up). Both use the same
// stereographic projection, so imagery, catalog stars and overlays line up.
//
// Mirrors: each survey is tried first at the ESA ESASky HiPS mirror (verified URL, CORS
// enabled), then by its CDS identifier, which Aladin resolves through the CDS MocServer.
import { RAD, raDecFromVec } from './astro.js?v=8054998e71';

const ALADIN_URL = 'https://cdn.jsdelivr.net/npm/aladin-lite@3.8.2/dist/aladin.js';

// pix = HiPS native pixel scale in degrees (hips_pixel_scale from each survey's properties file)
export const SURVEYS = [
  { id: 'dss2', name: 'DSS2 colour', band: 'Optical', wl: '≈ 400–600 nm photographic plates', epoch: '1975–1998',
    pix: 2.236e-4, c: '#e9dcc2', esa: 'https://skies.esac.esa.int/DSSColor/', cds: 'CDS/P/DSS2/color',
    credit: 'Digitized Sky Survey, STScI/NASA; colour HiPS by CDS', link: 'https://archive.stsci.edu/dss/acknowledging.html' },
  { id: 'sdss9', name: 'SDSS DR9 colour', band: 'Optical', wl: '≈ 380–840 nm (g, r, i)', epoch: '2008–2014',
    pix: 1.118e-4, c: '#f2d9a8', esa: 'https://skies.esac.esa.int/SDSS9Color/', cds: 'CDS/P/SDSS9/color', partial: 'Covers about 36% of the sky, mostly the northern galactic cap.',
    credit: 'Sloan Digital Sky Survey; HiPS by CDS', link: 'https://www.sdss.org/collaboration/citing-sdss/' },
  { id: 'halpha', name: 'Hydrogen-alpha', band: 'Optical line', wl: '656.3 nm H-α emission', epoch: '1997–2000 composite',
    pix: 0.01431, c: '#e4776a', esa: 'https://skies.esac.esa.int/FinkbeinerHa/', cds: 'CDS/P/Finkbeiner',
    credit: 'Finkbeiner (2003) H-α composite of VTSS, SHASSA and WHAM; HiPS by CDS', link: 'https://faun.rc.fas.harvard.edu/dfink/skymaps/halpha/' },
  { id: '2mass', name: '2MASS', band: 'Near-infrared', wl: 'J 1.2 · H 1.7 · Ks 2.2 µm', epoch: '1997–2001',
    pix: 2.236e-4, c: '#d9a2a0', esa: 'https://skies.esac.esa.int/2MASSColor/', cds: 'CDS/P/2MASS/color',
    credit: 'Two Micron All Sky Survey, UMass & IPAC/Caltech (NASA, NSF)', link: 'https://irsa.ipac.caltech.edu/data/2MASS/docs/releases/allsky/' },
  { id: 'wise', name: 'AllWISE', band: 'Mid-infrared', wl: 'W1 3.4 · W2 4.6 · W4 22 µm', epoch: '2010',
    pix: 4.473e-4, c: '#c99ad6', esa: 'https://skies.esac.esa.int/AllWISEColor/', cds: 'CDS/P/allWISE/color',
    credit: 'WISE, NASA/JPL-Caltech/UCLA; AllWISE atlas, IPAC', link: 'https://wise2.ipac.caltech.edu/docs/release/allwise/' },
  { id: 'iris', name: 'IRAS / IRIS', band: 'Far-infrared', wl: '12–100 µm', epoch: '1983',
    pix: 0.01431, c: '#e0a066', esa: 'https://skies.esac.esa.int/IRISColor/', cds: 'CDS/P/IRIS/color',
    credit: 'IRAS reprocessed as IRIS (Miville-Deschênes & Lagache 2005); HiPS by CDS', link: 'https://irsa.ipac.caltech.edu/data/IRIS/' },
  { id: 'haslam', name: 'Haslam 408 MHz', band: 'Radio', wl: '408 MHz (73 cm)', epoch: '1965–1982 survey, 2015 reprocessing',
    pix: 0.1145, c: '#8fb3e0', esa: 'https://skies.esac.esa.int/Haslam/Haslam408_dsds_Remazeilles2014_mod_HiPS/', cds: null,
    credit: 'Haslam et al. (1982), reprocessed by Remazeilles et al. (2015); Jodrell Bank', link: 'http://www.jb.man.ac.uk/research/cosmos/haslam_map/' },
  { id: 'fermi', name: 'Fermi LAT', band: 'Gamma rays', wl: 'High-energy γ-rays (GeV)', epoch: '2008–2012',
    pix: 0.01431, c: '#9fc7a8', esa: 'https://skies.esac.esa.int/FermiColor/', cds: 'CDS/P/Fermi/color',
    credit: 'Fermi Gamma-ray Space Telescope (NASA), via SkyView/HEASARC; HiPS by CDS', link: 'https://skyview.gsfc.nasa.gov/current/cgi/survey.pl' },
];

const PROBE_MS = 7000;

export class Imagery {
  constructor(el, onStatus) {
    this.el = el; this.onStatus = onStatus;
    this.state = 'idle'; // idle | loading | ready | failed
    this.survey = SURVEYS[0];
    this.mirror = {}; // survey id -> 'esa' | 'cds' | 'none'
    this.strength = 0;
  }

  status(state, detail) { this.state = state; this.detail = detail; this.onStatus?.(state, detail); }

  async ensure() {
    if (this.ready) return this.ready;
    this.ready = (async () => {
      this.status('loading', 'Loading the Aladin Lite sky viewer');
      if (!navigator.onLine) throw new Error('offline');
      const mod = await Promise.race([
        import(ALADIN_URL),
        new Promise((_, rej) => setTimeout(() => rej(new Error('viewer timeout')), 20000)),
      ]);
      const A = mod.default;
      await A.init;
      this.A = A;
      this.aladin = A.aladin(this.el, {
        survey: this.survey.esa.replace(/\/$/, ''), fov: 60, target: '0 +0', projection: 'STG', cooFrame: 'ICRS',
        showReticle: false, showZoomControl: false, showFullscreenControl: false, showLayersControl: false,
        showGotoControl: false, showFrame: false, showCooLocation: false, showProjectionControl: false,
        showSettingsControl: false, showShareControl: false, showStatusBar: false, showContextMenu: false,
        showCooGridControl: false, showSimbadPointerControl: false, showFov: false, showCooGrid: false,
        inertia: false, log: false, samp: false, backgroundColor: 'rgb(0,0,0)', pixelateCanvas: false,
      });
      this.aladin.setFoVRange?.(1e-4, 360);
      await this.use(this.survey, true);
      return this.aladin;
    })().catch(err => {
      this.status('failed', err.message === 'offline' ? 'You appear to be offline' : 'The survey viewer could not be loaded');
      this.ready = null;
      throw err;
    });
    return this.ready;
  }

  async probe(url) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), PROBE_MS);
    try {
      const r = await fetch(url.replace(/\/$/, '') + '/properties', { signal: ctl.signal, cache: 'force-cache' });
      if (!r.ok) return false;
      const txt = await r.text();
      return /hips_order\s*=/.test(txt) || /dataproduct_type/.test(txt);
    } catch { return false; } finally { clearTimeout(t); }
  }

  async use(survey, initial = false) {
    this.survey = survey;
    this.status('loading', `Connecting to ${survey.name}`);
    let src = this.mirror[survey.id];
    if (!src) {
      const cached = sessionStorageGet('orb.mirror.' + survey.id);
      if (cached) src = cached;
      else if (await this.probe(survey.esa)) src = 'esa';
      else if (survey.cds) src = 'cds';
      else src = 'none';
      this.mirror[survey.id] = src;
      if (src !== 'none') sessionStorageSet('orb.mirror.' + survey.id, src);
    }
    if (src === 'none') { this.status('failed', `${survey.name} is not reachable right now`); return false; }
    if (this.survey !== survey) return false; // user switched again while probing
    const target = src === 'esa' ? survey.esa.replace(/\/$/, '') : survey.cds;
    if (!initial || src !== 'esa') this.aladin.setBaseImageLayer(this.A.imageHiPS(target, { name: survey.name }));
    this.source = src === 'esa' ? 'ESA ESASky mirror' : 'CDS (Strasbourg)';
    this.status('ready', `${survey.name} via ${this.source}`);
    return true;
  }

  /** Native angular size of one survey pixel (deg). */
  pixelDeg() { return this.survey.pix; }

  /** Push the camera to Aladin. */
  sync(view, sky, strength) {
    this.strength = strength;
    const on = strength > 0.01 && this.aladin && this.state === 'ready';
    this.el.classList.toggle('on', !!on);
    if (!on) return;
    const f = view.f;
    const c = sky.toEqj(f);
    const { ra, dec } = raDecFromVec(c);
    // North (J2000 pole) on screen, to find Aladin's rotation that puts the zenith up.
    const p = sky.toHor([0, 0, 1]);
    const dot = p[0] * f[0] + p[1] * f[1] + p[2] * f[2];
    const t = [p[0] - dot * f[0], p[1] - dot * f[1], p[2] - dot * f[2]];
    const nx = t[0] * view.r[0] + t[1] * view.r[1] + t[2] * view.r[2];
    const ny = t[0] * view.u[0] + t[1] * view.u[1] + t[2] * view.u[2];
    let rot = Math.atan2(-nx, ny) * RAD;
    if (Math.abs(rot) < 1e-4) rot = 1e-4; // Aladin ignores a rotation of exactly 0
    const a = this.aladin;
    a.gotoRaDec(ra, dec);
    a.setFoV(Math.min(360, view.fov));
    a.setRotation(rot);
  }
}

function sessionStorageGet(k) { try { return sessionStorage.getItem(k); } catch { return null; } }
function sessionStorageSet(k, v) { try { sessionStorage.setItem(k, v); } catch { /* storage blocked */ } }
