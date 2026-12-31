import { cities, mapName, chooseMap } from '../map.js'
import { icon, head } from './input/ink.js'

const mapMark = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.2 5.6 7.7 3.3l-.2 15.5-5.4 2.3zM9 3.2l6.1 2.3.1 15.4-6.4-2.2zm7.5 2.2 5.4-2.3-.2 15.5-5.3 2.3z"/></svg>'

const style = `
.ink-city { position:relative; flex:none; display:flex; color:#fff3dc; font:italic 800 16px/1 sans-serif; text-transform:uppercase; opacity:0; visibility:hidden; transition:opacity .25s ease; }
.ink-city.on { opacity:1; visibility:visible; }
.ink-city button { display:flex; align-items:center; min-height:44px; margin:0; padding:0; border:0; background:none; color:inherit; font:inherit; cursor:pointer; touch-action:manipulation; }
.ink-city .chip { display:flex; align-items:center; gap:7px; height:36px; padding:0 13px; border-radius:999px; background:rgba(22,19,40,.78); white-space:nowrap; }
.ink-city .chip svg { width:17px; height:17px; fill:#ffbd75; flex:none; }
.ink-city .toggle:focus-visible .chip { outline:2px solid #ef6161; outline-offset:3px; }
@media (prefers-reduced-motion:reduce) { .ink-city { transition:none; } }
`
let styled = null
function styles() {
  if (styled?.isConnected) return
  styled = document.createElement('style')
  styled.textContent = style
  document.head.append(styled)
}

export function courseButton({open, current = mapName} = {}) {
  styles()
  const here = cities.find(c=>c.name === current) ?? cities[0]
  const root = document.createElement('nav')
  root.className = 'ink-city'
  root.setAttribute('aria-label','Course')
  root.innerHTML = `<button type="button" class="toggle" aria-haspopup="dialog">`+
    `<span class="chip">${mapMark}<span class="name"></span></span></button>`
  const toggle = root.querySelector('.toggle'), label = toggle.querySelector('.name')
  let visible = false, titled = null
  document.body.append(root)
  name(null)

  // The pill's words: the course raced now, or the city's own.
  function name(title) {
    const text = title || here.label
    if (text === titled) return
    titled = text
    label.textContent = text
    toggle.setAttribute('aria-label','Course: '+text+'. Open the map and the courses')
  }
  toggle.addEventListener('click',e=>{
    e.preventDefault()
    // The focus leaves, so Space jumps again after the page.
    if (e.detail) toggle.blur()
    open?.()
  })
  function show(allowed) {
    const on = !!allowed
    if (on === visible) return
    root.classList.toggle('on',visible = on)
  }
  return {show, name, node:root, get city() { return here.name }, end() { root.remove() }}
}

// The Map page: the local city map and course builder. No remote catalog.
//
// `courses`: {host: {current() (the course raced now,
// {code, id}, or null on the city's own), main() (the city's own course),
// race(course), make()}}. `choose`: off to the other city, on its own
// course. `look()`: the big map. `resume()`: back to the game.
export function mapPanel({courses, look, resume, current = mapName, choose = chooseMap}) {
  const here = cities.find(c=>c.name === current) ?? cities[0]
  const node = document.createElement('div')
  node.className = 'map-page'
  node.setAttribute('role','group')
  node.setAttribute('aria-labelledby','map-title')
  const body = `<div class="go">`+
    `<button type="button" class="view" data-act="view" aria-keyshortcuts="N">${icon('map')}<span>View map</span><kbd>N</kbd></button>`+
    `<button type="button" class="build" data-act="make">${icon('brick')}<span>Course Builder</span></button></div>`+
    `<div class="courses" role="menu" aria-label="Courses"><h3>Main courses</h3>${cities.map(c=>
      `<button type="button" class="row" role="menuitemradio" data-city="${c.name}" aria-checked="false">`+
      `<span class="rank">★</span><span class="what"><span class="name"></span><span class="by">Default</span></span>`+
      `<span class="done"></span></button>`).join('')}</div>`
  node.innerHTML = head('map-title','Map')+body
  for (const c of cities) node.querySelector(`[data-city="${c.name}"] .name`).textContent = c.label
  const list = node.querySelector('.courses')
  let back = () => {}, close = () => {}

  function open(panel, done, from = 'menu', shut = done) {
    back = done
    close = shut
    // The head again, with an X where it was opened straight from play.
    node.querySelector('header').outerHTML = head('map-title','Map',from === 'play')
    const now = courses?.host.current() ?? null
    for (const row of list.querySelectorAll('[data-city]')) row.setAttribute('aria-checked',String(!now && row.dataset.city === here.name))
    panel.append(node)
    ;(list.querySelector('[aria-checked="true"]') ?? node.querySelector('.view')).focus({preventScroll:true})
  }
  node.addEventListener('click',e=>{
    const hit = e.target.closest('button')
    if (!hit) return
    const act = hit.dataset.act
    if (act === 'back') return back()
    if (act === 'close') return close()
    if (act === 'view') return look?.()
    if (act === 'make') return courses?.host.make()
    // A city's own course: here, from its start; the other city's, there.
    const row = hit.closest('[data-city]')
    if (!row) return
    e.preventDefault()
    if (row.dataset.city !== here.name) choose(row.dataset.city)
    else courses?.host.main()
    resume?.()
  })
  return {node, open, label:'Map'}
}
