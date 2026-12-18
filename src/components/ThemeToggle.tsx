import { Moon, Sun } from 'lucide-react';
import type { Theme } from '../types';

export function ThemeToggle({ theme, onToggle }: { theme: Theme; onToggle: () => void }) {
  return <button className="icon-button theme-toggle" type="button" role="switch"
    aria-label="Dark mode" aria-checked={theme === 'dark'}
    title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'} onClick={onToggle}>
    {theme === 'dark' ? <Sun size={18} aria-hidden="true" /> : <Moon size={18} aria-hidden="true" />}
  </button>;
}
