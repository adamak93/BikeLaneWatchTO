/* Outside addresses the site links to or loads from. */

/** The City's road restrictions map, for City work without its own permit link. */
export const CITY_RESTRICTIONS_MAP =
  'https://www.toronto.ca/services-payments/streets-parking-transportation/road-restrictions-closures/restrictions-map/'

/** A traffic camera's latest image. `t` changes once a minute so the browser fetches a fresh one. */
export const cameraImageUrl = (id: number, at = Date.now()): string =>
  `https://opendata.toronto.ca/transportation/tmc/rescucameraimages/CameraImages/loc${id}.jpg?t=${Math.floor(at / 60000)}`
