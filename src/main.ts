import '@fontsource-variable/inter';
import '@fontsource-variable/space-grotesk';
import './style.css';
import { createApp } from 'vue';
import { createRouter, createWebHashHistory } from 'vue-router';
import { registerSW } from 'virtual:pwa-register';
import App from './App.vue';
import { loadCatalog } from './lib/data';
import DuelView from './views/DuelView.vue';
import PlanView from './views/PlanView.vue';
import StartView from './views/StartView.vue';

// Hash routing: GitHub Pages serves one index.html, and share links survive any base path.
const router = createRouter({
  history: createWebHashHistory(),
  routes: [
    { path: '/', name: 'start', component: StartView },
    { path: '/duel', name: 'duel', component: DuelView },
    { path: '/plan', name: 'plan', component: PlanView },
    { path: '/import/:code', name: 'import', component: StartView },
    { path: '/:rest(.*)*', redirect: '/' },
  ],
  scrollBehavior: () => ({ top: 0 }),
});

loadCatalog();
createApp(App).use(router).mount('#app');
registerSW({ immediate: true });
