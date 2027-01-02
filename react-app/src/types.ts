export type GalleryCat = 'chand' | 'wall' | 'lamp';
export type GalleryMat = 'crystal' | 'alab' | 'brass' | 'steel';

export interface GalleryItem {
  id: string;
  src: string;
  w: number;
  h: number;
  cat: GalleryCat;
  mat: GalleryMat;
  title: string;
}
