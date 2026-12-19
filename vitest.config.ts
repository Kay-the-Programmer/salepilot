import { configDefaults, defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// CI may check the backend out inside this folder for the browser tests.
export default mergeConfig(viteConfig({ command: 'serve', mode: 'test' }), defineConfig({
    test: { exclude: [...configDefaults.exclude, 's-back/**', 'e2e/**'] },
}));
