/* Sample data for ?demo, shaped like the real thing. The page shows a "SAMPLE DATA" banner (main.js). */

export function demoItems() {
  const now = Date.now();
  const base = { author: { handle: 'demo.bsky.social' }, url: 'https://bsky.app', media: { images: [], videos: [], links: [] }, notes: [], cleared: false, approx: false, verifiedBy: [], verified: false, stream: null, kind: 'sighting' };
  const mk = (o) => ({ ...base, created: o.when || new Date(now - 20 * 60e3), ...o });
  const mod = ['demo-source.bsky.social'];
  return [
    mk({ id: 'demo-1', where: 'Bloor St W & Islington Ave', what: 'Crew removing lane', heading: 'East toward Kipling', when: new Date(now - 35 * 60e3), coords: [43.64480, -79.52320], verified: true, verifiedBy: mod, text: '', notes: [{ by: mod[0], text: 'Confirmed with three photos. Two trucks and a skid steer.' }] }),
    mk({ id: 'demo-2', where: 'Bloor St W & Spadina Ave', what: 'Posted notice of upcoming work', when: new Date(now + 20 * 3600e3), coords: [43.66651, -79.40384], verified: true, verifiedBy: mod, text: '' }),
    mk({ id: 'demo-3', where: 'University Ave & Dundas St W', what: 'Crew/equipment staging', when: new Date(now - 10 * 60e3), coords: [43.65500, -79.38870], text: '' }),
  ];
}

export function demoPermits() { // shapes match what worker/permits.js produces
  const day = 864e5; const now = Date.now();
  const base = { contractor: 'Demo Contracting Ltd.', impact: 'High', source: 'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/', latlngs: [] };
  return [
    { ...base, id: 'permit-demo-1', permit: 'DEMO-1', street: 'Bloor St W', from: 'Royal York Rd', to: 'Clissold Rd', title: 'Bloor St W: Royal York Rd to Clissold Rd', details: 'Removal of asphalt and line marking. New asphalt and line configuration works.', start: new Date(now - 2 * day).toISOString(), end: new Date(now + 34 * day).toISOString(), status: 'active' },
    { ...base, id: 'permit-demo-2', permit: 'DEMO-2', street: 'Bloor St W', from: 'Islington Ave', to: 'Kipling Ave', title: 'Bloor St W: Islington Ave to Kipling Ave', details: 'Removal of line marking. New line configuration works.', start: new Date(now + 5 * day).toISOString(), end: new Date(now + 30 * day).toISOString(), status: 'planned' },
    { ...base, id: 'permit-demo-3', permit: 'DEMO-3', street: 'Bloor St W', from: 'Jane St', to: 'Runnymede Rd', title: 'Bloor St W: Jane St to Runnymede Rd', details: 'Line marking and lane configuration works.', start: new Date(now - 40 * day).toISOString(), end: new Date(now - 3 * day).toISOString(), status: 'ended' },
  ];
}

export function demoCityWork() { // shapes match `cityWork` from worker/permits.js
  const day = 864e5; const now = Date.now();
  const base = { impact: 'High', source: 'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/' };
  return [
    { ...base, id: 'permit-demo-city-1', permit: 'DEMO-C1', street: 'University Ave', from: 'Armoury St', to: 'Dundas St W', title: 'University Ave: Armoury St to Dundas St W', details: 'Installation of approximately 830 m of 300 mm watermain.', contractor: 'Demo Utilities Inc.', start: new Date(now - 30 * day).toISOString(), end: new Date(now + 200 * day).toISOString(), latlngs: [[43.65155, -79.38680], [43.65520, -79.38860]] },
    { ...base, id: 'permit-demo-city-2', permit: 'DEMO-C2', street: 'Avenue Rd', from: 'Davenport Rd', to: 'Davenport Rd', title: 'Avenue Rd: at Davenport Rd', details: 'Permanent Surface Reinstatement to Toronto water repairs.', contractor: null, impact: 'Medium', start: new Date(now + 3 * day).toISOString(), end: new Date(now + 10 * day).toISOString(), latlngs: [[43.67489, -79.39665], [43.67515, -79.39676]] },
  ];
}

export const demoTrustedSources = () => [{ handle: 'demo-source.bsky.social' }];
