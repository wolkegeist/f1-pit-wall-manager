// Paths to Ky's own artwork (team logos, driver photos, car side views) that live in the repo
// root (img/, assets/). In the repo the game sits in racer/, so the base is "../"; a build that
// ships the images beside index.html sets <meta name="media-base" content="./">.
const base = document.querySelector('meta[name="media-base"]')?.content ?? "../";

export const teamLogo = (id) => `${base}img/teams/${id}.png`;
export const carImg = (id) => `${base}assets/cars/${id}-left.webp`;
export const driverFull = (id) => `${base}img/drivers/full/${id}.webp`;
export const driverHead = (id) => `${base}img/drivers/${id}.png`;
