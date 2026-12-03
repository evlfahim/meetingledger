import { greet } from '../core/index';

const app = document.getElementById('app');
if (app) app.textContent = greet();
