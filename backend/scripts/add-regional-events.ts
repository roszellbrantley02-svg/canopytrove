/* eslint-disable no-console */
// Regional + upstate event expansion for the Travel & Events tab.
//
// Fills the geographic gaps identified on 2026-12-17: Hudson Valley,
// Finger Lakes, Capital District, Western NY, Central NY, Mohawk Valley,
// Adirondacks, and Southern Tier.
//
// Sources:
//   - revertnyc.com/events (Revert NYC brand pop-up calendar)
//   - cannabis.ny.gov/events (OCM Veterans & Cannabis Town Halls)
//   - fingerlakescannamarket.org/events-1 (Finger Lakes CannaMarket)
//   - dutchessroots.com (Dutchess Roots dispensary events)
//   - leafregister.com/calendar/state/new-york (Leaf Register NY calendar)
//
// Default = dry run. Pass `--execute` to apply.
//
//   FIREBASE_DATABASE_ID=canopytrove npx tsx \
//     backend/scripts/add-regional-events.ts [--execute]

import { initializeApp, applicationDefault, getApps } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { EVENTS_COLLECTION_NAME } from '../src/constants/collections';
import type { EventDoc } from '../src/services/eventsService';

const projectId = process.env.GCP_PROJECT || 'canopy-trove';
const databaseId = process.env.FIREBASE_DATABASE_ID || 'canopytrove';
const execute = process.argv.includes('--execute');

if (!getApps().length) {
  initializeApp({ credential: applicationDefault(), projectId });
}
const db = getFirestore(databaseId);

const NOW_ISO = new Date().toISOString();

function event(partial: Omit<EventDoc, 'createdAt' | 'updatedAt' | 'source' | 'hidden'>): EventDoc {
  return { ...partial, source: 'curated', hidden: false, createdAt: NOW_ISO, updatedAt: NOW_ISO };
}

const NEW_EVENTS: EventDoc[] = [
  // ── December 2026 (remaining) ─────────────────────────────────

  event({
    id: 'the-flowery-newburgh-2026-12-17',
    title: 'The Flowery — Newburgh Popup',
    summary:
      'The Flowery brings their curated cannabis selection to Newburgh with staff on hand for tastings and deals.',
    description:
      "The Flowery — one of New York's most popular cannabis brands — hosts a pop-up at their Newburgh location. Expect curated flower, concentrates, and edibles with staff recommendations and popup-exclusive deals.\n\nDecember 17, 3–6 PM, 142 NY-17K, Newburgh.",
    category: 'brand_activation',
    startsAt: '2026-12-17T15:00:00-05:00',
    endsAt: '2026-12-17T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'The Flowery',
    addressLine1: '142 NY-17K',
    city: 'Newburgh',
    region: 'Hudson Valley',
    state: 'NY',
    zip: '12550',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'The Flowery',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Hudson Valley', 'Newburgh', 'The Flowery'],
  }),

  event({
    id: 'good-life-collective-buffalo-2026-12-18',
    title: 'Good Life Collective — Buffalo Popup',
    summary:
      'Good Life Collective brings their dispensary experience to Forest Ave in Buffalo — tastings, deals, and community vibes.',
    description:
      'Good Life Collective hosts a holiday weekend popup at their Buffalo location on Forest Avenue. Sample products, meet the team, and pick up holiday deals.\n\nDecember 18, 12–3 PM, 577 Forest Ave, Buffalo.',
    category: 'brand_activation',
    startsAt: '2026-12-18T12:00:00-05:00',
    endsAt: '2026-12-18T15:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Good Life Collective',
    addressLine1: '577 Forest Ave',
    city: 'Buffalo',
    region: 'Western NY',
    state: 'NY',
    zip: '14222',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Good Life Collective',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Buffalo', 'Western NY', 'Holiday'],
  }),

  event({
    id: 'silver-therapeutics-albany-2026-12-18',
    title: 'Silver Therapeutics — Albany Popup',
    summary:
      'Silver Therapeutics hosts a holiday popup at their Albany Executive Park location with tastings and exclusive deals.',
    description:
      'Silver Therapeutics brings their holiday spirit to Albany with a popup at 10 Executive Park Drive. Expect curated flower, vapes, and edibles with staff guidance and holiday pricing.\n\nDecember 18, 4–7 PM, 10 Executive Park Dr, Albany.',
    category: 'brand_activation',
    startsAt: '2026-12-18T16:00:00-05:00',
    endsAt: '2026-12-18T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Silver Therapeutics',
    addressLine1: '10 Executive Park Dr',
    city: 'Albany',
    region: 'Capital District',
    state: 'NY',
    zip: '12203',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Silver Therapeutics',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Albany', 'Capital District', 'Holiday'],
  }),

  event({
    id: 'mellow-moose-lake-placid-2026-12-18',
    title: 'The Mellow Moose — Lake Placid Popup',
    summary:
      'The Adirondacks get a cannabis popup — The Mellow Moose brings products to Lake Placid for a holiday weekend affair.',
    description:
      'The Mellow Moose brings cannabis culture to the High Peaks region. A holiday weekend popup at 2192 Saranac Ave in Lake Placid — the furthest-north event on the Canopy Trove calendar.\n\nDecember 18, 2–5 PM, Lake Placid.',
    category: 'brand_activation',
    startsAt: '2026-12-18T14:00:00-05:00',
    endsAt: '2026-12-18T17:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'The Mellow Moose',
    addressLine1: '2192 Saranac Ave',
    city: 'Lake Placid',
    region: 'Adirondacks',
    state: 'NY',
    zip: '12946',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'The Mellow Moose',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Lake Placid', 'Adirondacks', 'North Country', 'Holiday'],
  }),

  event({
    id: 'sacred-bloom-vestal-2026-12-18',
    title: 'Sacred Bloom — Vestal Popup',
    summary:
      'Sacred Bloom hosts a Southern Tier holiday popup in Vestal with curated products and community vibes.',
    description:
      'Sacred Bloom brings their popup to the Binghamton/Vestal area for a Southern Tier holiday weekend event. Sample products and connect with the team.\n\nDecember 18, 4–7 PM, 1308 Vestal Pkwy E, Vestal.',
    category: 'brand_activation',
    startsAt: '2026-12-18T16:00:00-05:00',
    endsAt: '2026-12-18T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Sacred Bloom',
    addressLine1: '1308 Vestal Pkwy E',
    city: 'Vestal',
    region: 'Southern Tier',
    state: 'NY',
    zip: '13850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Sacred Bloom',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Vestal', 'Binghamton', 'Southern Tier', 'Holiday'],
  }),

  // ── January 2027 ──────────────────────────────────────────────

  event({
    id: 'veterans-cannabis-albany-2027-01-07',
    title: 'Veterans & Cannabis Town Hall — Albany',
    summary:
      'NY Office of Cannabis Management hosts a Veterans & Cannabis town hall at Albany Public Library — community Q&A and resources.',
    description:
      'The NY Office of Cannabis Management hosts a Veterans & Cannabis town hall at the Albany Public Library Large Auditorium. A robust presentation and Q&A session covering market updates, resources, workforce trainings, and medical cannabis for veterans.\n\nJanuary 7, 1–4 PM ET, 161 Washington Avenue, Albany.',
    category: 'advocacy',
    startsAt: '2027-01-07T13:00:00-05:00',
    endsAt: '2027-01-07T16:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Albany Public Library (Large Auditorium)',
    addressLine1: '161 Washington Avenue',
    city: 'Albany',
    region: 'Capital District',
    state: 'NY',
    zip: '12210',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'NY Office of Cannabis Management',
    websiteUrl: 'https://cannabis.ny.gov/event/veterans-cannabis-albany',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['OCM', 'Veterans', 'Town hall', 'Albany', 'Capital District', 'Government'],
  }),

  event({
    id: 'mango-cannabis-rochester-2027-01-08',
    title: 'Mango Cannabis — Rochester Popup',
    summary:
      'Mango Cannabis brings their popup to Rochester — tastings, product showcases, and brand community.',
    description:
      'Mango Cannabis hosts a recurring monthly popup in Rochester at 3553 W Henrietta Rd. Expect curated flower, concentrates, and accessories with staff recommendations.\n\nJanuary 8, 4–7 PM, Rochester.',
    category: 'brand_activation',
    startsAt: '2027-01-08T16:00:00-05:00',
    endsAt: '2027-01-08T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Mango Cannabis',
    addressLine1: '3553 W Henrietta Rd',
    city: 'Rochester',
    region: 'Western NY',
    state: 'NY',
    zip: '14623',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Mango Cannabis / Revert NYC',
    websiteUrl: 'https://www.revertnyc.com/event/mango-dispensary-popup-11',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Rochester', 'Western NY', 'Mango Cannabis'],
  }),

  event({
    id: 'lucky-green-ladies-kingston-2027-01-09',
    title: 'Lucky Green Ladies — Kingston Popup',
    summary:
      'Lucky Green Ladies hosts a women-centered cannabis popup in Kingston — community, education, and product exploration.',
    description:
      'Lucky Green Ladies brings their women-centered cannabis community event to 365 S Wall St in Kingston. A welcoming space for education, product exploration, and community connection.\n\nJanuary 9, 11 AM–2 PM, 365 S Wall St, Kingston.',
    category: 'brand_activation',
    startsAt: '2027-01-09T11:00:00-05:00',
    endsAt: '2027-01-09T14:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Lucky Green Ladies',
    addressLine1: '365 S Wall St',
    city: 'Kingston',
    region: 'Hudson Valley',
    state: 'NY',
    zip: '12401',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Lucky Green Ladies',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Kingston', 'Hudson Valley', 'Women in cannabis', 'Community'],
  }),

  event({
    id: 'veterans-cannabis-ithaca-2027-01-13',
    title: 'Veterans & Cannabis Town Hall — Ithaca',
    summary:
      'OCM brings the Veterans & Cannabis town hall to Ithaca at Tompkins County Public Library.',
    description:
      'The NY Office of Cannabis Management hosts a Veterans & Cannabis town hall at the Tompkins County Public Library. Presentation and Q&A covering market updates, resources, and medical cannabis for veterans in the Finger Lakes region.\n\nJanuary 13, 4–6 PM ET, 101 East Green Street, Ithaca.',
    category: 'advocacy',
    startsAt: '2027-01-13T16:00:00-05:00',
    endsAt: '2027-01-13T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Tompkins County Public Library',
    addressLine1: '101 East Green Street',
    city: 'Ithaca',
    region: 'Finger Lakes',
    state: 'NY',
    zip: '14850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'NY Office of Cannabis Management',
    websiteUrl: 'https://cannabis.ny.gov/event/veterans-cannabis-ithaca',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['OCM', 'Veterans', 'Town hall', 'Ithaca', 'Finger Lakes', 'Government'],
  }),

  event({
    id: 'ruby-farms-poughkeepsie-2027-01-16',
    title: 'Ruby Farms Pop-Up @ Dutchess Roots',
    summary:
      'Ruby Farms cultivator pop-up hosted by Dutchess Roots in Poughkeepsie — meet the growers, sample Dutch-lineage cultivars.',
    description:
      'Ruby Farms — a Hudson Valley cultivator known for classic cultivars and rare Dutch-lineage strains — hosts a pop-up at Dutchess Roots Dispensary. Meet the growers and sample their products.\n\nJanuary 16, 4–6 PM, 2615 South Road, Poughkeepsie.',
    category: 'brand_activation',
    startsAt: '2027-01-16T16:00:00-05:00',
    endsAt: '2027-01-16T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Dutchess Roots Dispensary',
    addressLine1: '2615 South Road',
    city: 'Poughkeepsie',
    region: 'Hudson Valley',
    state: 'NY',
    zip: '12601',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Dutchess Roots / Ruby Farms',
    websiteUrl: 'https://www.dutchessroots.com/event/ruby-farms-pop-up-2/',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Ruby Farms', 'Poughkeepsie', 'Hudson Valley', 'Cultivator'],
  }),

  event({
    id: 'puff-puff-laugh-dario-2027-01-16',
    title: 'Puff Puff Laugh — with Dario Joseph',
    summary:
      'Cannabis-friendly comedy night at 330 West in Ithaca — laugh, unwind, and enjoy a chill evening.',
    description:
      'Finger Lakes CannaMarket and 330 West present Puff Puff Laugh — a cannabis-friendly comedy night featuring Dario Joseph.\n\nJanuary 16, 7 PM, 330 West, Ithaca.',
    category: 'consumer',
    startsAt: '2027-01-16T19:00:00-05:00',
    endsAt: '2027-01-16T21:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: '330 West',
    addressLine1: '330 W State St',
    city: 'Ithaca',
    region: 'Finger Lakes',
    state: 'NY',
    zip: '14850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Finger Lakes CannaMarket',
    websiteUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-dario-joseph',
    ticketUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-dario-joseph',
    isFree: false,
    priceLabel: 'See organizer',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Comedy', 'Ithaca', 'Finger Lakes', 'Consumer', 'Puff Puff Laugh'],
  }),

  event({
    id: 'madame-jane-schenectady-2027-01-21',
    title: 'Madame Jane — Schenectady Popup',
    summary:
      'Madame Jane returns to State Street in Schenectady for a popup with tastings, deals, and Capital District community vibes.',
    description:
      'Madame Jane hosts a recurring popup at 102 State St in Schenectady. Expect curated products, staff recommendations, and deals.\n\nJanuary 21, 4–7 PM, 102 State St, Schenectady.',
    category: 'brand_activation',
    startsAt: '2027-01-21T16:00:00-05:00',
    endsAt: '2027-01-21T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Madame Jane',
    addressLine1: '102 State St',
    city: 'Schenectady',
    region: 'Capital District',
    state: 'NY',
    zip: '12305',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Madame Jane',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Schenectady', 'Capital District', 'Madame Jane'],
  }),

  event({
    id: 'rise-east-syracuse-2027-01-22',
    title: 'RISE Dispensaries — East Syracuse Popup',
    summary:
      'RISE Dispensaries brings their adult-use popup to East Syracuse with tastings, deals, and staff guidance.',
    description:
      'RISE Dispensaries hosts an adult-use popup at their East Syracuse location. Sample products and take advantage of popup pricing.\n\nJanuary 22, 12–3 PM, 6701 Manlius Center Rd, East Syracuse.',
    category: 'brand_activation',
    startsAt: '2027-01-22T12:00:00-05:00',
    endsAt: '2027-01-22T15:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'RISE Dispensaries',
    addressLine1: '6701 Manlius Center Rd',
    city: 'East Syracuse',
    region: 'Central NY',
    state: 'NY',
    zip: '13057',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'RISE Dispensaries / Revert NYC',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Syracuse', 'Central NY', 'RISE', 'Adult use'],
  }),

  event({
    id: 'puff-puff-laugh-eric-2027-01-22',
    title: 'Puff Puff Laugh — with Eric Camp',
    summary: 'Cannabis-friendly comedy night at 330 West in Ithaca — Eric Camp headlines.',
    description:
      'Finger Lakes CannaMarket and 330 West present Puff Puff Laugh — cannabis-friendly comedy night featuring Eric Camp.\n\nJanuary 22, 7 PM, 330 West, Ithaca.',
    category: 'consumer',
    startsAt: '2027-01-22T19:00:00-05:00',
    endsAt: '2027-01-22T21:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: '330 West',
    addressLine1: '330 W State St',
    city: 'Ithaca',
    region: 'Finger Lakes',
    state: 'NY',
    zip: '14850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Finger Lakes CannaMarket',
    websiteUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-eric-camp',
    ticketUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-eric-camp',
    isFree: false,
    priceLabel: 'See organizer',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Comedy', 'Ithaca', 'Finger Lakes', 'Consumer', 'Puff Puff Laugh'],
  }),

  event({
    id: 'puff-puff-laugh-rachel-2027-01-30',
    title: 'Puff Puff Laugh — with Rachel Daze',
    summary:
      'Cannabis-friendly comedy night at 330 West in Ithaca — Rachel Daze closes out the January series.',
    description:
      'Finger Lakes CannaMarket and 330 West present Puff Puff Laugh — cannabis-friendly comedy night featuring Rachel Daze.\n\nJanuary 30, 7 PM, 330 West, Ithaca.',
    category: 'consumer',
    startsAt: '2027-01-30T19:00:00-05:00',
    endsAt: '2027-01-30T21:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: '330 West',
    addressLine1: '330 W State St',
    city: 'Ithaca',
    region: 'Finger Lakes',
    state: 'NY',
    zip: '14850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Finger Lakes CannaMarket',
    websiteUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-rachel-daze',
    ticketUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-puff-laugh-with-rachel-daze',
    isFree: false,
    priceLabel: 'See organizer',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Comedy', 'Ithaca', 'Finger Lakes', 'Consumer', 'Puff Puff Laugh'],
  }),

  // ── February 2027 ─────────────────────────────────────────────

  event({
    id: 'cannabis-central-clifton-park-2027-02-05',
    title: 'Cannabis Central — Clifton Park Popup',
    summary:
      'Cannabis Central hosts a popup in Clifton Park — Capital District community event with tastings and deals.',
    description:
      'Cannabis Central brings their popup to 1520 Crescent Rd in Clifton Park. A Capital District community event with product showcases and deals.\n\nFebruary 5, 2–6 PM, Clifton Park.',
    category: 'brand_activation',
    startsAt: '2027-02-05T14:00:00-05:00',
    endsAt: '2027-02-05T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Cannabis Central',
    addressLine1: '1520 Crescent Rd',
    city: 'Clifton Park',
    region: 'Capital District',
    state: 'NY',
    zip: '12065',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Cannabis Central',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Clifton Park', 'Capital District', 'Community'],
  }),

  event({
    id: 'route-20-albany-2027-02-06',
    title: 'Route 20 Dispensary — Albany Popup',
    summary:
      'Route 20 Dispensary hosts an Albany popup on Western Ave with tastings and product showcases.',
    description:
      'Route 20 Dispensary brings their popup to 2028 Western Ave in Albany. Sample products and meet the team.\n\nFebruary 6, 3–6 PM, 2028 Western Ave, Albany.',
    category: 'brand_activation',
    startsAt: '2027-02-06T15:00:00-05:00',
    endsAt: '2027-02-06T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Route 20 Dispensary',
    addressLine1: '2028 Western Ave',
    city: 'Albany',
    region: 'Capital District',
    state: 'NY',
    zip: '12203',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Route 20 Dispensary',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Albany', 'Capital District', 'Route 20'],
  }),

  event({
    id: 'high-society-hudson-falls-2027-02-06',
    title: 'High Society Dispensary — Hudson Falls Popup',
    summary:
      'High Society brings cannabis culture to Hudson Falls / Glens Falls — a North Country community event.',
    description:
      'High Society Dispensary hosts a popup at 345 Main St in Hudson Falls, bringing cannabis community events to the Glens Falls / North Country region.\n\nFebruary 6, 2–5 PM, Hudson Falls.',
    category: 'brand_activation',
    startsAt: '2027-02-06T14:00:00-05:00',
    endsAt: '2027-02-06T17:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'High Society Dispensary',
    addressLine1: '345 Main St',
    city: 'Hudson Falls',
    region: 'North Country',
    state: 'NY',
    zip: '12839',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'High Society Dispensary',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Hudson Falls', 'Glens Falls', 'North Country', 'Adirondacks'],
  }),

  event({
    id: 'veterans-cannabis-utica-2027-02-08',
    title: 'Veterans & Cannabis Town Hall — Utica',
    summary:
      'OCM hosts a Veterans & Cannabis town hall in Utica — community Q&A and resources at Utica Library.',
    description:
      'The NY Office of Cannabis Management hosts a Veterans & Cannabis town hall at Utica Library. Presentation and Q&A covering market updates, resources, and medical cannabis for veterans in the Mohawk Valley.\n\nFebruary 8, 5–7 PM ET, 303 Genesee Street, Utica.',
    category: 'advocacy',
    startsAt: '2027-02-08T17:00:00-05:00',
    endsAt: '2027-02-08T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Utica Library',
    addressLine1: '303 Genesee Street',
    city: 'Utica',
    region: 'Mohawk Valley',
    state: 'NY',
    zip: '13501',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'NY Office of Cannabis Management',
    websiteUrl: 'https://cannabis.ny.gov/event/veterans-cannabis-utica',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['OCM', 'Veterans', 'Town hall', 'Utica', 'Mohawk Valley', 'Government'],
  }),

  event({
    id: 'mango-cannabis-rochester-2027-02-12',
    title: 'Mango Cannabis — Rochester Popup (Feb)',
    summary:
      'Mango Cannabis returns to Rochester for their February popup — tastings, showcases, and brand community.',
    description:
      'Mango Cannabis hosts their February popup in Rochester at 3553 W Henrietta Rd.\n\nFebruary 12, 4–7 PM, Rochester.',
    category: 'brand_activation',
    startsAt: '2027-02-12T16:00:00-05:00',
    endsAt: '2027-02-12T19:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Mango Cannabis',
    addressLine1: '3553 W Henrietta Rd',
    city: 'Rochester',
    region: 'Western NY',
    state: 'NY',
    zip: '14623',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Mango Cannabis / Revert NYC',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Rochester', 'Western NY', 'Mango Cannabis'],
  }),

  event({
    id: 'lucky-green-ladies-2yr-2027-02-19',
    title: 'Lucky Green Ladies — 2 Year Anniversary',
    summary:
      'Lucky Green Ladies celebrates two years in Kingston with a special anniversary popup.',
    description:
      'Lucky Green Ladies celebrates their 2-year anniversary with a special popup at 365 S Wall St in Kingston. A milestone event for the women-centered cannabis community in the Hudson Valley.\n\nFebruary 19, 3–6 PM, Kingston.',
    category: 'brand_activation',
    startsAt: '2027-02-19T15:00:00-05:00',
    endsAt: '2027-02-19T18:00:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'Lucky Green Ladies',
    addressLine1: '365 S Wall St',
    city: 'Kingston',
    region: 'Hudson Valley',
    state: 'NY',
    zip: '12401',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Lucky Green Ladies',
    websiteUrl: 'https://www.revertnyc.com/events',
    ticketUrl: null,
    isFree: true,
    priceLabel: 'Free',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Brand popup', 'Kingston', 'Hudson Valley', 'Anniversary', 'Women in cannabis'],
  }),

  event({
    id: 'puff-and-paint-ithaca-2027-02-20',
    title: 'Puff and Paint — Ithaca',
    summary:
      'Sip, paint, and unwind — a cannabis-friendly paint-and-sip night at NRE Space in Ithaca.',
    description:
      'Finger Lakes CannaMarket presents Puff and Paint at NRE Space in Ithaca. A cannabis-friendly paint-and-sip event — all skill levels welcome, supplies provided.\n\nFebruary 20, 7 PM, NRE Space, Ithaca.',
    category: 'consumer',
    startsAt: '2027-02-20T19:00:00-05:00',
    endsAt: '2027-02-20T21:30:00-05:00',
    timezone: 'America/New_York',
    allDay: false,
    isMultiDay: false,
    venueName: 'NRE Space',
    addressLine1: 'NRE Space, Ithaca',
    city: 'Ithaca',
    region: 'Finger Lakes',
    state: 'NY',
    zip: '14850',
    placeId: null,
    latitude: null,
    longitude: null,
    hasDrivableLocation: true,
    organizerName: 'Finger Lakes CannaMarket',
    websiteUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-and-paint-2027-02-20-19-00',
    ticketUrl:
      'https://www.fingerlakescannamarket.org/event-details/puff-and-paint-2027-02-20-19-00',
    isFree: false,
    priceLabel: 'See organizer',
    ageRestriction: '21+',
    photoUrl: null,
    tags: ['Paint and sip', 'Ithaca', 'Finger Lakes', 'Consumer', 'Creative'],
  }),
];

// ---------------------------------------------------------------------------
// Execute
// ---------------------------------------------------------------------------

async function run() {
  console.log('='.repeat(80));
  console.log(`Mode: *** ${execute ? 'EXECUTE — writes will happen' : 'DRY RUN'} ***`);
  console.log(`Target: ${projectId} / ${databaseId} / ${EVENTS_COLLECTION_NAME}`);
  console.log('='.repeat(80));
  console.log(`\nSeeding ${NEW_EVENTS.length} regional/upstate events.\n`);

  let written = 0;
  let failed = 0;

  for (const evt of NEW_EVENTS) {
    if (execute) {
      try {
        await db.collection(EVENTS_COLLECTION_NAME).doc(evt.id).set(evt);
        console.log(`  [ok]  wrote  ${evt.id}  ("${evt.title}")`);
        written++;
      } catch (err) {
        console.error(`  [err] ${evt.id}: ${err instanceof Error ? err.message : String(err)}`);
        failed++;
      }
    } else {
      console.log(`  [dry] ${evt.id}  ("${evt.title}")  city=${evt.city}  region=${evt.region}`);
      written++;
    }
  }

  console.log(`\n${'-'.repeat(80)}`);
  console.log(`Done: ${written} written, ${failed} failed`);
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
