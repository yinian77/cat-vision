export interface Cat {
  id: string;
  name: string;
  createdAt: number;
}

export interface CatPhoto {
  id: string;
  catId: string;
  imagePath: string;
  sharpness: number;
  brightness: number;
  qualityOk: boolean;
  createdAt: number;
}
