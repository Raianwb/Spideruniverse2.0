// A dedicated graphics page for the pause menu. It changes the existing
// quality governor rather than creating a second, disconnected settings state.
import { head, icon } from './ink.js'

const FPS = ['auto','30','60','90','120']

const MODES = [
  {id:'auto',name:'Auto',detail:'Adapts rendering to the phone and scene.',glyph:'gauge'},
  {id:'high',name:'High',detail:'Requests the highest available visual quality.',glyph:'sun'},
  {id:'low',name:'Low',detail:'Uses the lighter rendering preset.',glyph:'moon'}
]

function markup(mode,direct,fps) {
  return head('graphics-title','Graphics',direct) +
    `<section class="graphics-page" aria-labelledby="graphics-title">
      <p class="lead">Choose how Spideruniverse renders on this device.</p>
      <div class="graphics-modes" role="group" aria-label="Graphics quality">
        ${MODES.map(item=>`
          <button type="button" class="graphics-mode" data-quality="${item.id}" aria-pressed="${mode===item.id}">
            <span class="glyph">${icon(item.glyph)}</span>
            <span class="copy"><strong>${item.name}</strong><small>${item.detail}</small></span>
            <span class="state" aria-hidden="true">${mode===item.id?'✓':''}</span>
          </button>`).join('')}
      </div>
      <h3 class="graphics-subtitle">Frame rate cap</h3>
      <div class="graphics-fps" role="group" aria-label="Maximum rendered frames per second">
        ${FPS.map(value=>`<button type="button" data-fps="${value}" aria-pressed="${fps===value}">${value==='auto'?'Auto':value+' FPS'}</button>`).join('')}
      </div>
      <p class="note">This setting caps drawing only. Gameplay physics remains fixed at 60 steps per second. 90 and 120 FPS require a display and browser that support those refresh rates.</p>
      <p class="note">Textures and model detail stay bundled at their original resolution. Auto adjusts render workload, not texture files.</p>
    </section>`
}

export function graphicsPanel({mode=()=> 'auto',select=()=>false,fps=()=> 'auto',selectFps=()=>false}={}) {
  const node=document.createElement('div')
  node.className='graphics-page-wrap'
  let back=()=>{},close=()=>{}
  function paint() {
    const current=mode()
    for(const button of node.querySelectorAll('[data-quality]')) {
      const selected=button.dataset.quality===current
      button.setAttribute('aria-pressed',String(selected))
      const state=button.querySelector('.state')
      if(state)state.textContent=selected?'✓':''
    }
    for(const button of node.querySelectorAll('[data-fps]'))
      button.setAttribute('aria-pressed',String(button.dataset.fps===fps()))
  }
  node.addEventListener('click',event=>{
    const button=event.target.closest('button')
    if(!button)return
    if(button.dataset.act==='back')return back()
    if(button.dataset.act==='close')return close()
    if(button.dataset.quality) {
      select(button.dataset.quality)
      paint()
    }
    if(button.dataset.fps) {
      selectFps(button.dataset.fps)
      paint()
    }
  })
  return {
    label:'Graphics',
    open(panel,done,from='menu',shut=done) {
      back=done
      close=shut
      node.innerHTML=markup(mode(),from==='play',fps())
      panel.append(node)
      paint()
      node.querySelector('[aria-pressed="true"]')?.focus({preventScroll:true})
    }
  }
}
