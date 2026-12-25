import { defineConfig } from 'vite';
import { fileURLToPath } from 'node:url';

const page = (name) => fileURLToPath(new URL(`./${name}.html`, import.meta.url));

// 多页面（MPA）：每个分类一个独立 html，点菜单整页跳转
// base 用相对路径：推到 GitHub Pages 后不管仓库叫什么名字都能直接访问
export default defineConfig({
  base: './',
  server: { port: 5173, host: '127.0.0.1' },
  preview: { port: 4173, host: '127.0.0.1' },
  build: {
    target: 'es2020',
    outDir: 'dist',
    assetsInlineLimit: 0,
    rollupOptions: {
      input: {
        index: page('index'),
        tree: page('tree'),
        wall: page('wall'),
        bless: page('bless'),
      },
    },
  },
});
