// Spacecraft trajectories from JPL Horizons (state vectors, ecliptic J2000,
// km and km/s). Each craft is split into segments by centre: the Sun for
// cruise, a planet near a flyby or during an orbital tour, the Earth for
// Earth-orbiting and L2 observatories. Flyby windows are found by scanning
// for the planet's sphere of influence around the given closest-approach
// date. Output: public/data/spacecraft/<id>.bin (Float32 x y z vx vy vz per
// sample, segments back to back) and src/data/generated/spacecraft.json
// (segment table). The app interpolates between samples (Kepler about the
// segment's centre, or cubic Hermite for L2 halo orbits).
// Run: node scripts/fetch-spacecraft.mjs [id ...]
import { mkdirSync, writeFileSync, existsSync, readFileSync } from 'node:fs';

const OUT_BIN = 'public/data/spacecraft';
const OUT_JSON = 'src/data/generated/spacecraft.json';
mkdirSync(OUT_BIN, { recursive: true });

const CENTERS = {
  sun: { code: '500@10', gm: 132712440041.9 },
  earth: { code: '500@399', gm: 398600.435 },
  jupiter: { code: '500@599', gm: 126686531.9, soi: 48.2e6 },
  saturn: { code: '500@699', gm: 37931206.2, soi: 54.8e6 },
  uranus: { code: '500@799', gm: 5793951.3, soi: 51.8e6 },
  neptune: { code: '500@899', gm: 6835099.5, soi: 86.8e6 },
  pluto: { code: '500@999', gm: 975.5, soi: 3.1e6 },
  mercury: { code: '500@199', gm: 22031.87, soi: 0.112e6 },
  // Small bodies orbited for months (centre = the app's body id; SPK ids).
  vesta: { code: '500@2000004', gm: 17.288 },
  ceres: { code: '500@2000001', gm: 62.6284 },
  bennu: { code: '500@2101955', gm: 4.89e-9 },
  churyumov: { code: '500@1000012', gm: 6.66e-7 },
  venus: { code: '500@299', gm: 324858.592 },
  mars: { code: '500@499', gm: 42828.375 },
  moon: { code: '500@301', gm: 4902.8001 },
  eros: { code: '500@2000433', gm: 4.463e-4 },
  // Not a centre Horizons offers: the craft and the asteroid are both asked for from the Sun, and subtracted.
  ryugu: { body: '162173;', gm: 3.0e-8 },
};

/**
 * start/end: Horizons coverage (UTC dates). cruise: step for Sun-centred
 * parts. home: a single centre for the whole span (Earth orbiters). visits:
 * planet flybys (closest approach) and tours (arrival .. end of data).
 */
const CRAFT = {
  hubble: { cmd: '-48', start: '1990-04-25T03:00', end: '2027-01-30', home: 'earth', step: '6 h' },
  iss: { cmd: '-125544', start: '1998-11-20', end: '2026-12-21', home: 'earth', step: '6 h' },
  chandra: { cmd: '-151', start: '1999-08-08', end: '2027-04-27', home: 'earth', step: '6 h' },
  tess: { cmd: '-95', start: '2018-04-19', end: '2028-05-19', home: 'earth', step: '6 h' },
  jwst: { cmd: '-170', start: '2021-12-25T14:00', end: '2031-11-15', home: 'earth', step: '1 d', interp: 'hermite' },
  euclid: { cmd: '-680', start: '2023-07-02', end: '2031-10-04', home: 'earth', step: '1 d', interp: 'hermite' },
  gaia: {
    cmd: '-139479',
    start: '2013-12-20',
    end: '2060-01-01',
    parts: [
      { center: 'earth', start: '2013-12-20', end: '2025-04-01', step: '1 d', interp: 'hermite' },
      { center: 'sun', start: '2025-04-01', end: '2060-01-01', step: '5 d' },
    ],
  },
  spitzer: { cmd: '-79', start: '2003-08-26', end: '2060-01-01', cruise: '5 d' },
  kepler: { cmd: '-227', start: '2009-03-08', end: '2060-01-01', cruise: '5 d' },
  voyager1: { cmd: '-31', start: '1977-09-06', end: '2060-01-01', cruise: '3 d', visits: [['jupiter', '1979-03-05'], ['saturn', '1980-11-12']] },
  voyager2: {
    cmd: '-32',
    start: '1977-08-21',
    end: '2060-01-01',
    cruise: '3 d',
    visits: [['jupiter', '1979-07-09'], ['saturn', '1981-08-26'], ['uranus', '1986-01-24'], ['neptune', '1989-08-25']],
  },
  pioneer10: { cmd: '-23', start: '1972-03-04', end: '2049-12-31', cruise: '3 d', visits: [['jupiter', '1973-12-04']] },
  pioneer11: { cmd: '-24', start: '1973-04-07', end: '2049-12-31', cruise: '3 d', visits: [['jupiter', '1974-12-03'], ['saturn', '1979-09-01']] },
  newhorizons: { cmd: '-98', start: '2006-01-20', end: '2049-12-31', cruise: '3 d', visits: [['jupiter', '2007-02-28'], ['pluto', '2015-07-14']] },
  parker: { cmd: '-96', start: '2018-08-13', end: '2029-12-31', cruise: '12 h' },
  juno: { cmd: '-61', start: '2011-08-06', end: '2028-09-01', cruise: '2 d', visits: [['jupiter', '2016-07-05', 'tour']] },
  cassini: { cmd: '-82', start: '1997-10-16', end: '2017-09-15T10:30', cruise: '2 d', visits: [['jupiter', '2000-12-30'], ['saturn', '2004-07-01', 'tour']] },
  clipper: { cmd: '-159', start: '2024-10-15', end: '2034-09-02', cruise: '2 d', visits: [['jupiter', '2030-04-11', 'tour']] },
  juice: { cmd: '-28', start: '2023-04-15', end: '2031-07-20', cruise: '2 d' },
  dawn: {
    cmd: '-203',
    start: '2007-09-27T13:00',
    end: '2030-01-01',
    parts: [
      { center: 'sun', start: '2007-09-27T13:00', end: '2011-07-16', step: '2 d' },
      { center: 'vesta', start: '2011-07-16', end: '2012-09-05', step: '2 h' },
      { center: 'sun', start: '2012-09-05', end: '2015-03-06', step: '2 d' },
      { center: 'ceres', start: '2015-03-06', end: '2030-01-01', step: '6 h' },
    ],
  },
  osirisrex: {
    cmd: '-64',
    start: '2016-09-09',
    end: '2030-03-22',
    parts: [
      { center: 'sun', start: '2016-09-09', end: '2018-12-03', step: '2 d' },
      { center: 'bennu', start: '2018-12-03', end: '2021-05-10', step: '2 h' },
      { center: 'sun', start: '2021-05-10', end: '2030-03-22', step: '2 d' },
    ],
  },
  rosetta: {
    cmd: '-226',
    start: '2004-03-02T10:00',
    end: '2016-09-30T10:30',
    parts: [
      { center: 'sun', start: '2004-03-02T10:00', end: '2014-08-06', step: '2 d' },
      { center: 'churyumov', start: '2014-08-06', end: '2016-09-30T10:30', step: '1 h' },
    ],
  },
  messenger: {
    cmd: '-236',
    start: '2004-08-03T08:00',
    end: '2015-04-30T19:20',
    parts: [
      { center: 'sun', start: '2004-08-03T08:00', end: '2011-03-15', step: '1 d' },
      { center: 'mercury', start: '2011-03-15', end: '2015-04-30T19:20', step: '1 h' },
    ],
  },
  galileo: { cmd: '-77', start: '1989-10-19T02:00', end: '2003-09-21T18:50', cruise: '2 d', visits: [['jupiter', '1995-12-07', 'tour']] },
  // Lucy: Jupiter Trojans (Earth flybys 2022, 2024, 2030 sampled daily from the Sun); DART to its
  // impact on Dimorphos; Hera, ESA's follow-up, arriving at Didymos.
  lucy: { cmd: '-49', start: '2021-10-16T12:00', end: '2033-03-02', cruise: '1 d' },
  dart: { cmd: '-135', start: '2021-11-24T08:00', end: '2022-09-26T23:00', cruise: '12 h' },
  hera: { cmd: '-91', start: '2024-10-07T17:00', end: '2027-01-12', cruise: '1 d' },
  // BepiColombo: cruise (flybys of Earth, Venus and Mercury sampled daily from the Sun), Mercury orbit
  // from 21 Nov 2026. Artemis I: Orion's 25-day flight round the Moon, about the Earth. Curiosity and
  // Perseverance: cruise to Mars up to entry; on the surface the app keeps them at their landing sites.
  bepicolombo: { cmd: '-121', start: '2018-10-20T03:00', end: '2027-04-10', cruise: '1 d', visits: [['mercury', '2026-11-21', 'tour']] },
  artemis1: { cmd: '-1023', start: '2022-11-16T09:00', end: '2022-12-11T17:00', home: 'earth', step: '20 m', interp: 'hermite' },
  curiosity: { cmd: '-76', start: '2011-11-26T16:00', end: '2012-08-06T05:00', cruise: '6 h' },
  perseverance: { cmd: '-168', start: '2020-07-30T13:00', end: '2021-02-18T20:30', cruise: '6 h' },
  // Earth orbiters: half a day between samples (the conics of both neighbours fill in).
  tiangong: { cmd: '-148274', start: '2021-04-29', end: '2027-01-22', home: 'earth', step: '12 h' },
  terra: { cmd: '-125994', start: '1999-12-19', end: '2027-01-22', home: 'earth', step: '12 h' },
  aqua: { cmd: '-127424', start: '2002-05-04', end: '2027-01-22', home: 'earth', step: '12 h' },
  aura: { cmd: '-128376', start: '2004-07-15', end: '2027-01-22', home: 'earth', step: '12 h' },
  oco2: { cmd: '-140059', start: '2014-07-02', end: '2027-01-22', home: 'earth', step: '12 h' },
  smap: { cmd: '-140376', start: '2015-01-31T06:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  nisar: { cmd: '-165053', start: '2025-07-30T06:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  jason3: { cmd: '-141240', start: '2016-01-17T12:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  swift: { cmd: '-128485', start: '2004-11-20T12:00', end: '2026-11-03', home: 'earth', step: '12 h' },
  nustar: { cmd: '-138358', start: '2012-06-13T12:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  spherex: { cmd: '-163182', start: '2025-03-12T06:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  neowise: { cmd: '-163', start: '2009-12-14T18:00', end: '2024-11-01', home: 'earth', step: '12 h' },
  galex: { cmd: '-127783', start: '2003-04-28T06:00', end: '2013-06-28', home: 'earth', step: '12 h' },
  sdo: { cmd: '-136395', start: '2010-02-11T18:00', end: '2027-01-31', home: 'earth', step: '12 h' },
  goes19: { cmd: '-160133', start: '2024-06-26', end: '2027-01-22', home: 'earth', step: '12 h' },
  xmm: { cmd: '-125989', start: '1999-12-10T12:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  integral: { cmd: '-198', start: '2002-10-17T18:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  mms: { cmd: '-140482', start: '2015-03-12T18:00', end: '2027-01-22', home: 'earth', step: '12 h' },
  mir: { cmd: '-116609', start: '1986-02-19T12:00', end: '2001-03-23', home: 'earth', step: '12 h' },
  // Round the Sun–Earth points L1 and L2 (after the loops that took them there).
  soho: { cmd: '-21', start: '1995-12-03', end: '2027-02-01', home: 'earth', step: '1 d', interp: 'hermite' },
  ace: { cmd: '-92', start: '2006-07-03', end: '2027-03-01', home: 'earth', step: '1 d', interp: 'hermite' },
  dscovr: { cmd: '-78', start: '2015-02-12', end: '2027-01-03', home: 'earth', step: '1 d', interp: 'hermite' },
  imap: { cmd: '-43', start: '2025-09-25', end: '2027-01-03', home: 'earth', step: '1 d', interp: 'hermite' },
  aditya: { cmd: '-156', start: '2023-09-19', end: '2027-03-22', home: 'earth', step: '1 d', interp: 'hermite' },
  roman: { cmd: '-211', start: '2026-08-31', end: '2028-12-13', home: 'earth', step: '1 d', interp: 'hermite' },
  genesis: { cmd: '-47', start: '2001-08-12', end: '2004-09-07', home: 'earth', step: '1 d', interp: 'hermite' },
  artemis2: { cmd: '-1024', start: '2026-04-02T02:30', end: '2026-04-10T23:30', home: 'earth', step: '20 m', interp: 'hermite' },
  wind: {
    cmd: '-8',
    start: '1994-11-02',
    end: '2027-02-28',
    parts: [
      { center: 'earth', start: '1994-11-02', end: '2004-07-01', step: '12 h' },
      { center: 'earth', start: '2004-07-01', end: '2027-02-28', step: '1 d', interp: 'hermite' },
    ],
  },
  wmap: {
    cmd: '-165',
    start: '2001-07-01',
    end: '2009-04-07',
    parts: [
      { center: 'earth', start: '2001-07-01', end: '2001-08-10', step: '6 h' },
      { center: 'earth', start: '2001-08-10', end: '2009-04-07', step: '1 d', interp: 'hermite' },
    ],
  },
  lisapf: {
    cmd: '-141043',
    start: '2015-12-03T06:00',
    end: '2017-06-30',
    parts: [
      { center: 'earth', start: '2015-12-03T06:00', end: '2015-12-13', step: '2 h' },
      { center: 'earth', start: '2015-12-13', end: '2017-06-30', step: '1 d', interp: 'hermite' },
    ],
  },
  herschel: {
    cmd: '-486',
    start: '2009-05-15',
    end: '2049-12-30',
    parts: [
      { center: 'earth', start: '2009-05-15', end: '2013-06-17', step: '1 d', interp: 'hermite' },
      { center: 'sun', start: '2013-06-17', end: '2049-12-30', step: '5 d' },
    ],
  },
  planck: {
    cmd: '-489',
    start: '2009-05-15',
    end: '2049-12-30',
    parts: [
      { center: 'earth', start: '2009-05-15', end: '2013-10-21', step: '1 d', interp: 'hermite' },
      { center: 'sun', start: '2013-10-21', end: '2049-12-30', step: '5 d' },
    ],
  },
  // Round the Sun.
  stereoa: {
    cmd: '-234',
    start: '2006-10-27',
    end: '2027-04-01',
    parts: [
      { center: 'earth', start: '2006-10-27', end: '2007-01-25', step: '12 h', interp: 'hermite' },
      { center: 'sun', start: '2007-01-25', end: '2027-04-01', step: '2 d' },
    ],
  },
  stereob: {
    cmd: '-235',
    start: '2006-10-27',
    end: '2024-10-25',
    parts: [
      { center: 'earth', start: '2006-10-27', end: '2007-01-25', step: '12 h', interp: 'hermite' },
      { center: 'sun', start: '2007-01-25', end: '2024-10-25', step: '2 d' },
    ],
  },
  solo: { cmd: '-144', start: '2020-02-11', end: '2030-11-19', cruise: '1 d' },
  psyche: { cmd: '-255', start: '2023-10-14', end: '2029-02-26', cruise: '1 d' },
  escblue: { cmd: '-9', start: '2025-11-14', end: '2027-09-11', cruise: '12 h' },
  escgold: { cmd: '-10', start: '2025-11-14', end: '2027-09-09', cruise: '12 h' },
  hayabusa2: {
    cmd: '-37',
    start: '2014-12-04',
    end: '2027-03-04',
    parts: [
      { center: 'sun', start: '2014-12-04', end: '2018-06-27', step: '1 d' },
      { center: 'ryugu', start: '2018-06-27', end: '2019-11-13', step: '6 h', interp: 'hermite' },
      { center: 'sun', start: '2019-11-13', end: '2027-03-04', step: '1 d' },
    ],
  },
  hayabusa: { cmd: '-130', start: '2009-01-27', end: '2010-06-13T13:00', cruise: '1 d' },
  near: {
    cmd: '-93',
    start: '1996-02-20',
    end: '2001-02-12',
    parts: [
      { center: 'sun', start: '1996-02-20', end: '2000-02-14', step: '1 d' },
      { center: 'eros', start: '2000-02-14', end: '2001-02-12', step: '2 h' },
    ],
  },
  stardust: { cmd: '-29', start: '1999-02-08', end: '2011-03-12', cruise: '1 d' },
  deepimpact: { cmd: '-140', start: '2005-01-13', end: '2013-08-08', cruise: '1 d' },
  ds1: { cmd: '-30', start: '1998-10-25', end: '2001-12-18', cruise: '1 d' },
  biosentinel: { cmd: '-70007', start: '2022-11-22', end: '2028-01-01', cruise: '1 d' },
  mmx: { cmd: '-239', start: '2026-10-20', end: '2027-01-15', cruise: '1 d' },
  roadster: { cmd: '-143205', start: '2018-02-08', end: '2060-01-01', cruise: '5 d' },
  mariner2: { cmd: '-2', start: '1962-08-28', end: '1962-12-31', cruise: '1 d' },
  tianwen1: { cmd: '-9901491', start: '2020-07-24', end: '2021-02-10', cruise: '1 d' },
  akatsuki: {
    cmd: '-5',
    start: '2010-05-22',
    end: '2024-04-27',
    parts: [
      { center: 'sun', start: '2010-05-22', end: '2015-12-07', step: '1 d' },
      { center: 'venus', start: '2015-12-07', end: '2024-04-27', step: '12 h' },
    ],
  },
  venusexpress: {
    cmd: '-248',
    start: '2005-11-10',
    end: '2014-12-31',
    parts: [
      { center: 'sun', start: '2005-11-10', end: '2006-04-11T08:00', step: '1 d' },
      { center: 'venus', start: '2006-04-11T08:00', end: '2014-12-31', step: '6 h' },
    ],
  },
  // Mars: cruise, then in orbit (or on the surface: the app keeps landers at their sites).
  mro: {
    cmd: '-74',
    start: '2005-08-13',
    end: '2027-01-03',
    parts: [
      { center: 'sun', start: '2005-08-13', end: '2006-03-11', step: '1 d' },
      { center: 'mars', start: '2006-03-11', end: '2027-01-03', step: '12 h' },
    ],
  },
  odyssey: {
    cmd: '-53',
    start: '2001-04-08',
    end: '2027-02-22',
    parts: [
      { center: 'sun', start: '2001-04-08', end: '2001-10-24T03:00', step: '1 d' },
      { center: 'mars', start: '2001-10-24T03:00', end: '2027-02-22', step: '12 h' },
    ],
  },
  maven: {
    cmd: '-202',
    start: '2013-11-19',
    end: '2026-02-28',
    parts: [
      { center: 'sun', start: '2013-11-19', end: '2014-09-22T03:00', step: '1 d' },
      { center: 'mars', start: '2014-09-22T03:00', end: '2026-02-28', step: '12 h' },
    ],
  },
  marsexpress: {
    cmd: '-41',
    start: '2003-06-03',
    end: '2030-01-01',
    parts: [
      { center: 'sun', start: '2003-06-03', end: '2003-12-25T04:00', step: '1 d' },
      { center: 'mars', start: '2003-12-25T04:00', end: '2030-01-01', step: '12 h' },
    ],
  },
  tgo: {
    cmd: '-143',
    start: '2016-03-15',
    end: '2030-01-01',
    parts: [
      { center: 'sun', start: '2016-03-15', end: '2016-10-19T17:00', step: '1 d' },
      { center: 'mars', start: '2016-10-19T17:00', end: '2030-01-01', step: '12 h' },
    ],
  },
  hope: {
    cmd: '-62',
    start: '2020-07-20',
    end: '2027-04-14',
    parts: [
      { center: 'sun', start: '2020-07-20', end: '2021-02-09T17:00', step: '1 d' },
      { center: 'mars', start: '2021-02-09T17:00', end: '2027-04-14', step: '12 h' },
    ],
  },
  mom: {
    cmd: '-3',
    start: '2013-12-01',
    end: '2022-11-25',
    parts: [
      { center: 'sun', start: '2013-12-01', end: '2014-09-24T03:00', step: '1 d' },
      { center: 'mars', start: '2014-09-24T03:00', end: '2022-11-25', step: '12 h' },
    ],
  },
  insight: { cmd: '-189', start: '2018-05-06', end: '2018-11-26T19:30', cruise: '12 h' },
  phoenix: { cmd: '-84', start: '2007-08-05', end: '2008-05-25T23:00', cruise: '12 h' },
  spirit: { cmd: '-254', start: '2003-06-11', end: '2004-01-04T04:00', cruise: '12 h' },
  opportunity: { cmd: '-253', start: '2003-07-08T12:00', end: '2004-01-25T04:30', cruise: '12 h' },
  pathfinder: { cmd: '-530', start: '1997-02-05', end: '1997-07-04T16:30', cruise: '12 h' },
  // The Moon.
  lro: {
    cmd: '-85',
    start: '2009-06-19',
    end: '2028-06-11',
    parts: [
      { center: 'earth', start: '2009-06-19', end: '2009-06-23T12:00', step: '1 h', interp: 'hermite' },
      { center: 'moon', start: '2009-06-23T12:00', end: '2028-06-11', step: '12 h' },
    ],
  },
  danuri: {
    cmd: '-155',
    start: '2022-08-05',
    end: '2027-07-01',
    parts: [
      { center: 'earth', start: '2022-08-05', end: '2022-12-17', step: '6 h', interp: 'hermite' },
      { center: 'moon', start: '2022-12-17', end: '2027-07-01', step: '12 h' },
    ],
  },
  capstone: {
    cmd: '-1176',
    start: '2022-07-05',
    end: '2026-08-14',
    parts: [
      { center: 'earth', start: '2022-07-05', end: '2022-11-14', step: '6 h', interp: 'hermite' },
      { center: 'moon', start: '2022-11-14', end: '2026-08-14', step: '3 h' },
    ],
  },
  chandrayaan2: {
    cmd: '-152',
    start: '2019-07-22T12:00',
    end: '2027-01-15',
    parts: [
      { center: 'earth', start: '2019-07-22T12:00', end: '2019-08-20T06:00', step: '2 h' },
      { center: 'moon', start: '2019-08-20T06:00', end: '2027-01-15', step: '12 h' },
    ],
  },
  vikram: {
    cmd: '-158',
    start: '2023-07-14T12:00',
    end: '2023-08-23T12:00',
    parts: [
      { center: 'earth', start: '2023-07-14T12:00', end: '2023-08-05T15:00', step: '2 h' },
      { center: 'moon', start: '2023-08-05T15:00', end: '2023-08-23T12:00', step: '2 h' },
    ],
  },
  ladee: {
    cmd: '-12',
    start: '2013-09-07T06:00',
    end: '2014-04-18',
    parts: [
      { center: 'earth', start: '2013-09-07T06:00', end: '2013-10-06T12:00', step: '2 h' },
      { center: 'moon', start: '2013-10-06T12:00', end: '2014-04-18', step: '3 h' },
    ],
  },
  grail: {
    cmd: '-177',
    start: '2011-09-10T15:00',
    end: '2012-12-17',
    parts: [
      { center: 'earth', start: '2011-09-10T15:00', end: '2012-01-01', step: '6 h', interp: 'hermite' },
      { center: 'moon', start: '2012-01-01', end: '2012-12-17', step: '3 h' },
    ],
  },
  clementine: {
    cmd: '-40',
    start: '1994-02-20',
    end: '1994-05-03',
    parts: [
      { center: 'moon', start: '1994-02-20', end: '1994-05-03', step: '2 h' },
    ],
  },
  ulysses: { cmd: '-55', start: '1990-10-06T20:00', end: '2009-06-30', cruise: '2 d', visits: [['jupiter', '1992-02-08']] },
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const JD_UNIX = 2440587.5;
const jd = (iso) => Date.parse(iso.length <= 10 ? `${iso}T00:00Z` : `${iso}Z`) / 86400000 + JD_UNIX;
const iso = (j) => new Date((j - JD_UNIX) * 86400000).toISOString().slice(0, 16).replace('T', ' ');
const stepDays = (s) => {
  const [n, u] = s.split(' ');
  return Number(n) * ({ d: 1, h: 1 / 24, m: 1 / 1440 }[u] ?? 1);
};

/** Rows [jd, x, y, z, vx, vy, vz] from Horizons, chunked under its line limit. */
async function vectors(cmd, center, startJd, endJd, step) {
  if (CENTERS[center].body) {
    const [a, b] = [await vectors(cmd, 'sun', startJd, endJd, step), await vectors(CENTERS[center].body, 'sun', startJd, endJd, step)];
    const at = new Map(b.map((r) => [r[0].toFixed(5), r]));
    return a.filter((r) => at.has(r[0].toFixed(5))).map((r) => r.map((v, i) => (i ? v - at.get(r[0].toFixed(5))[i] : v)));
  }
  const dStep = stepDays(step);
  const rows = [];
  const CHUNK = 20000 * dStep;
  for (let a = startJd; a < endJd - 1e-9; a += CHUNK) {
    const b = Math.min(endJd, a + CHUNK);
    const u = new URL('https://ssd.jpl.nasa.gov/api/horizons.api');
    u.search = new URLSearchParams({
      format: 'json',
      COMMAND: `'${cmd}'`,
      EPHEM_TYPE: 'VECTORS',
      CENTER: `'${CENTERS[center].code}'`,
      START_TIME: `'JD ${a.toFixed(6)}'`,
      STOP_TIME: `'JD ${b.toFixed(6)}'`,
      STEP_SIZE: `'${step.replace(' ', '')}'`,
      REF_PLANE: 'ECLIPTIC',
      REF_SYSTEM: 'ICRF',
      OUT_UNITS: 'KM-S',
      VEC_TABLE: '2',
      CSV_FORMAT: 'YES',
      OBJ_DATA: 'NO',
    });
    let text = '';
    for (let i = 0; ; i++) {
      try {
        const j = await (await fetch(u)).json();
        text = j.result ?? '';
        if (!text.includes('$$SOE')) throw new Error(text.slice(0, 400) || JSON.stringify(j).slice(0, 400));
        break;
      } catch (e) {
        if (i > 3) throw e;
        await sleep(3000 * (i + 1));
      }
    }
    const body = text.split('$$SOE')[1].split('$$EOE')[0];
    for (const line of body.trim().split('\n')) {
      const c = line.split(',').map((s) => s.trim());
      const r = [Number(c[0]), ...c.slice(2, 8).map(Number)];
      if (r.every(Number.isFinite) && (!rows.length || r[0] > rows[rows.length - 1][0] + 1e-7)) rows.push(r);
    }
    await sleep(250);
  }
  return rows;
}

/** Span [a, b] (JD) where the craft is inside the planet's sphere of influence. */
async function soiWindow(cmd, planet, caIso, tour, startJd, endJd) {
  const ca = jd(caIso);
  const a = Math.max(startJd, ca - 260);
  const b = tour ? Math.min(endJd, ca + 30) : Math.min(endJd, ca + 260);
  const rows = await vectors(cmd, planet, a, b, '1 d');
  const soi = CENTERS[planet].soi;
  const inside = rows.filter((r) => Math.hypot(r[1], r[2], r[3]) < soi);
  if (!inside.length) throw new Error(`${cmd}: never inside ${planet}'s SOI near ${caIso}`);
  return [inside[0][0], tour ? endJd : inside[inside.length - 1][0]];
}

const only = process.argv.slice(2);
const table = existsSync(OUT_JSON) ? JSON.parse(readFileSync(OUT_JSON, 'utf8')) : { craft: {} };
for (const [id, c] of Object.entries(CRAFT)) {
  if (only.length && !only.includes(id)) continue;
  const startJd = jd(c.start);
  const endJd = jd(c.end);
  // Segment plan: explicit parts, one home centre, or cruise around visits.
  let plan = [];
  if (c.parts) plan = c.parts.map((p) => ({ center: p.center, a: jd(p.start), b: jd(p.end), step: p.step, interp: p.interp ?? 'kepler' }));
  else if (c.home) plan = [{ center: c.home, a: startJd, b: endJd, step: c.step, interp: c.interp ?? 'kepler' }];
  else {
    let t = startJd;
    for (const [planet, ca, tour] of c.visits ?? []) {
      const [a, b] = await soiWindow(c.cmd, planet, ca, !!tour, startJd, endJd);
      if (a > t) plan.push({ center: 'sun', a: t, b: a, step: c.cruise, interp: 'kepler' });
      // Flybys sampled hourly; tours every 3 h (Kepler about the planet fills in).
      plan.push({ center: planet, a, b, step: tour ? '3 h' : '1 h', interp: 'kepler' });
      t = b;
    }
    if (t < endJd) plan.push({ center: 'sun', a: t, b: endJd, step: c.cruise, interp: 'kepler' });
  }
  const segments = [];
  const chunks = [];
  let offset = 0;
  for (const s of plan) {
    const rows = await vectors(c.cmd, s.center, s.a, s.b, s.step);
    const f = new Float32Array(rows.length * 6);
    rows.forEach((r, i) => f.set(r.slice(1), i * 6));
    chunks.push(f);
    segments.push({ center: s.center, gm: CENTERS[s.center].gm, t0: rows[0][0], step: stepDays(s.step), n: rows.length, offset, interp: s.interp });
    offset += rows.length;
    console.log(id.padEnd(12), s.center.padEnd(8), iso(rows[0][0]), '→', iso(rows[rows.length - 1][0]), String(rows.length).padStart(6), 'samples');
  }
  const all = new Float32Array(offset * 6);
  let o = 0;
  for (const f of chunks) {
    all.set(f, o);
    o += f.length;
  }
  writeFileSync(`${OUT_BIN}/${id}.bin`, Buffer.from(all.buffer));
  table.craft[id] = { horizons: c.cmd, startJd: segments[0].t0, endJd: segments[segments.length - 1].t0 + (segments[segments.length - 1].n - 1) * segments[segments.length - 1].step, segments };
  writeFileSync(OUT_JSON, JSON.stringify(table, null, 1));
}
