import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'path';

export default defineConfig(({ command }) => {
  const isDev = command === 'serve';
  
  return {
    plugins: [react()],
    define: {
      'process.env': {}
    },
    build: {
      lib: {
        entry: resolve(__dirname, 'src/main.tsx'),
        name: 'SupportWidget',
        fileName: (format) => `support-widget.${format}.js`,
        formats: ['es', 'umd']
      },
      rollupOptions: {
        // external: ['react', 'react-dom'], // Removed to bundle React and ReactDOM
        // output: {
        //   globals: {
        //     react: 'React',
        //     'react-dom': 'ReactDOM'
        //   }
        // }
      },
      sourcemap: true
    },
    server: {
      open: isDev ? '/src/index.html' : '/examples/index.html',
      port: 3000
    }
  };
});
