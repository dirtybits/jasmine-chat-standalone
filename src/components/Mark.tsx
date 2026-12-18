import { asset } from '../assets';

export function Mark({ size = 28 }: { size?: number }) {
  return <img src={asset('jasmine-flower.png')} width={size} height={size} alt="" />;
}
