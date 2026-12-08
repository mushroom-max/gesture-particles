import { defineConfig } from 'vite';

export default defineConfig({
  // 相对路径，保证 dist 可以放在任意子目录或静态托管根目录。
  base: './',
  server: {
    host: true,
  },
  build: {
    target: 'es2022',
    sourcemap: false,
  },
});
