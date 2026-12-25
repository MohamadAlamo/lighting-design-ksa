/**
 * Rooms shown on /3d. Each one is a self-contained page on the server, next to the client pages
 * (uploaded with server-setup/Upload Design.command). Never put a client's name here or in the file name.
 */
export interface Design3d {
  id: string;
  title: string;
  text: string;
  image: string;
  file: string;
  /** shown while it opens, so people on mobile data know what to expect */
  sizeMb: number;
}

export const DESIGNS_3D: Design3d[] = [
  {
    id: 'dining-room',
    title: 'Dining room',
    text: 'Compare four chandelier shapes over the same table, by day or in evening light.',
    image: '/assets/3d/dining-room.jpg',
    file: '/3d-dining-room.html',
    sizeMb: 7,
  },
  {
    id: 'villa',
    title: 'Villa walkthrough',
    text: 'Walk from room to room and try a different chandelier in each one.',
    image: '/assets/3d/villa.jpg',
    file: '/3d-villa.html',
    sizeMb: 10,
  },
];
