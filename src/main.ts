import 'leaflet/dist/leaflet.css';
import './style.css';
import { createMapView } from './map/mapView';
import { initControls } from './ui/controls';
import { renderAboutPage } from './ui/about';

const viewApp = document.getElementById('view-app')!;
const viewAbout = document.getElementById('view-about')!;

function route(): void {
  const about = window.location.hash === '#about';
  viewApp.classList.toggle('hidden', about);
  viewAbout.classList.toggle('hidden', !about);
  if (about) {
    renderAboutPage();
  } else {
    // Leaflet needs a visible container to size itself correctly.
    requestAnimationFrame(() => mapHandles.map.invalidateSize());
  }
}

const mapHandles = createMapView(document.getElementById('map')!);
initControls(mapHandles);

window.addEventListener('hashchange', route);
route();