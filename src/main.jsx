import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { decemberTournament } from '../shared/decemberTournament.js'
import JarvisAdminTools from './JarvisAdminTools.jsx'
import JarvisHomepageSync from './JarvisHomepageSync.jsx'
import JarvisRegistrationSync from './JarvisRegistrationSync.jsx'
import { TournamentPublic, TournamentRoster } from './TournamentPublic.jsx'
import FallSoftballRegistration from './FallSoftballRegistration.jsx'
import FallCaptainRoster from './FallCaptainRoster.jsx'
import FallSoftballSchedule from './FallSoftballSchedule.jsx'
import WinterSoftball from './WinterSoftball.jsx'

const params = new URLSearchParams(window.location.search)
const isTournament = window.location.pathname === '/tournaments' || params.has('tournament')
const isRoster = window.location.pathname === '/tournament-roster' || params.has('roster')
const isFallSoftball = window.location.pathname === '/fall-softball'
const isFallCaptain = window.location.pathname === '/fall-softball-captain'
const isFallSchedule = window.location.pathname === '/fall-softball-schedule'
const isWinter = window.location.pathname === '/winter-softball'
const special = isWinter || isTournament || isRoster || isFallSoftball || isFallCaptain || isFallSchedule

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isWinter ? <WinterSoftball /> : isRoster ? <TournamentRoster /> :
      isTournament ? (params.get("tournament") === decemberTournament.key ? <App /> : <TournamentPublic />) :
      isFallSchedule ? <FallSoftballSchedule /> :
      isFallCaptain ? <FallCaptainRoster /> :
      isFallSoftball ? <FallSoftballRegistration /> :
      <App />}
    {!special && <JarvisAdminTools />}
    {!special && <JarvisHomepageSync />}
    {!special && <JarvisRegistrationSync />}
  </StrictMode>
)
