/**
 * Rooms and pieces shown on /3d. Each one is a self-contained page on the server, next to the client pages
 * (uploaded with server-setup/Upload Design.command). Never put a client's name here or in the file name.
 * More can be added from the admin panel (Client designs, "Show on the website").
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

const room = (id: string, title: string, sizeMb: number, text: string): Design3d => ({
  id, title, text, sizeMb, image: `/assets/3d/${id}.jpg`, file: `/3d-${id}.html`,
});

export const DESIGNS_3D: Design3d[] = [
  room('villa', 'Villa walkthrough', 10, 'Walk from room to room and try a different chandelier in each one.'),
  room('dining-room', 'Dining room', 7, 'Compare four chandelier shapes over the same table, by day or in evening light.'),
  room('living-hall', 'Living hall', 3, 'Three bronze arcs with clear glass bowls. Compare three layouts under the same ceiling.'),
  room('crystal-ribbon', 'Crystal ribbon', 1, 'A ribbon of crystal triangles falling through an entrance hall, in turquoise or clear.'),
  room('crystal-flowers', 'Crystal flowers', 1, 'Branches of crystal petals under a round ceiling. Change the arrangement and the drop.'),
  room('fiber-optic', 'Fiber optic over a pool', 1, 'White and blue light falling seven metres to the water. Look at it from the pool.'),
  room('bedroom-globes', 'Bedroom glass globes', 1, 'A cluster over the seating and pendants beside the bed. Mix clear, amber and grey glass.'),
  room('glass-partition', 'Textured glass partition', 1, 'Hand-made glass panels on slim metal pipes. Compare steel and champagne gold.'),
];
