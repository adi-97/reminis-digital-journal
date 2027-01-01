import '@fontsource/lora/400.css'
import '@fontsource/lora/400-italic.css'
import '@fontsource/lora/500.css'
import '@fontsource/lora/600.css'
import '@fontsource/caveat/400.css'
import '@fontsource/caveat/600.css'
import './styles.css'
import './opening.css'
import './looks.css'
import './layout.css'
import { createRoot } from 'react-dom/client'
import { lastJournal, Library } from './Library'
import { applyPersonal, storedPersonal } from './themes'

applyPersonal(storedPersonal(lastJournal()))
createRoot(document.getElementById('root')!).render(<Library />)
