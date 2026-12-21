import batteryImg from '../assets/turbomax-battery.png';
import batteryFrontImg from '../assets/turbomax-front.png';
import batterySideImg from '../assets/turbomax-side.png';
import logoImg from '../assets/azar-battery-logo.png';
import heroBgImg from '../assets/hero-studio-bg.jpg';
import heroBgVideo from '../assets/hero-studio-bg.mp4';
import homeContentBgVideo from '../assets/home-content-background.mp4';
import type { Product } from '../types';

export const ASSETS = {
  batteryImg,
  batteryFrontImg,
  batterySideImg,
  logoImg,
  heroBgImg,
  heroBgVideo,
  homeContentBgVideo,
};

export function getProductImage(variant: Product['imageVariant']): string {
  if (variant === 'front') return batteryFrontImg;
  if (variant === 'side') return batterySideImg;
  return batteryImg;
}

export function resolveProductImage(product: Pick<Product, 'imageVariant' | 'imageUrl'>): string {
  return product.imageUrl || getProductImage(product.imageVariant);
}
