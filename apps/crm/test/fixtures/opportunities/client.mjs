import { mount } from 'svelte';
import './fixture.css';
import '../brand.ts';
import App from './App.svelte';
mount(App, { target: document.querySelector('#app') });
