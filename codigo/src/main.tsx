import '@fontsource/cormorant-garamond/latin-400.css';
import '@fontsource/cormorant-garamond/latin-500.css';
import '@fontsource-variable/manrope/wght.css';
import { render } from 'preact';
import { App } from './interfaz/App';
import './interfaz/estilos.css';

render(<App />, document.getElementById('app')!);
