import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FiDownload, FiLock } from 'react-icons/fi'
import factCheck from '../assets/mychoice/fact-check.webp'
import factCheckSample from '../assets/mychoice/fact-check-sample.webp'
import myVote from '../assets/mychoice/my-vote.webp'
import myVoteSample from '../assets/mychoice/my-vote-sample.webp'
import './MyChoice.css'

const DESIGNS = [
  { id: 'fact-check', label: 'Fact Check', background: factCheck, sample: factCheckSample },
  { id: 'my-vote', label: 'My Choice, My Vote', background: myVote, sample: myVoteSample },
]

// The new designs share the same portrait and nameplate coordinates.
const ARTWORK_SIZE = { width: 1061, height: 1280 }
const PORTRAIT = { x: 164, y: 392, width: 733, height: 710 }
const NAMEPLATE = { x: 531, y: 1148, width: 545, height: 55 }
const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp']
const MAX_PHOTO_SIZE = 20 * 1024 * 1024

function photoFraming(wholePhoto = false) {
  return { zoom: 100, horizontal: 0, vertical: wholePhoto ? 0 : 30, wholePhoto }
}

function automaticFraming(photo) {
  const aspect = photo.naturalWidth / photo.naturalHeight
  return photoFraming(aspect < 0.62 || aspect > 1.8)
}

async function loadImage(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  return image
}

function drawPortrait(context, photo, framing, layer) {
  const { x, y, width, height } = PORTRAIT
  const padding = framing.wholePhoto ? 34 : 0
  const scaleToFit = framing.wholePhoto ? Math.min : Math.max
  const scale = scaleToFit(
    (width - padding * 2) / photo.naturalWidth,
    (height - padding * 2) / photo.naturalHeight,
  ) * framing.zoom / 100
  const photoWidth = photo.naturalWidth * scale
  const photoHeight = photo.naturalHeight * scale
  const offsetX = Math.max(0, (photoWidth - width) / 2) * framing.horizontal / 100
  const offsetY = Math.max(0, (photoHeight - height) / 2) * framing.vertical / 100

  const portrait = layer.getContext('2d')
  portrait.clearRect(0, 0, width, height)
  portrait.save()
  portrait.beginPath()
  portrait.roundRect(0, 0, width, height, [82, 82, 24, 24])
  portrait.clip()
  portrait.drawImage(
    photo,
    (width - photoWidth) / 2 + offsetX,
    (height - photoHeight) / 2 + offsetY,
    photoWidth,
    photoHeight,
  )

  // Feather the top and bottom so the photo sits naturally against the poster.
  const fade = portrait.createLinearGradient(0, 0, 0, height)
  fade.addColorStop(0, 'transparent')
  fade.addColorStop(0.032, 'black')
  fade.addColorStop(0.951, 'black')
  fade.addColorStop(1, 'transparent')
  portrait.globalCompositeOperation = 'destination-in'
  portrait.fillStyle = fade
  portrait.fillRect(0, 0, width, height)
  portrait.restore()
  context.drawImage(layer, x, y)
}

function drawPreview(canvas, artwork, photo, text, framing, portraitLayer) {
  const context = canvas.getContext('2d')
  if (!context) return false

  context.drawImage(photo ? artwork.background : artwork.sample, 0, 0)
  if (photo) drawPortrait(context, photo, framing, portraitLayer)

  const caption = text || 'YOUR NAME HERE'
  const maxSize = 55
  context.fillStyle = '#0b4419'
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.font = `italic bold ${maxSize}px Arial, sans-serif`
  const bounds = context.measureText(caption)
  const textWidth = Math.max(bounds.width, bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight)
  const textHeight = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent
  const fit = Math.min(1, NAMEPLATE.width / textWidth, NAMEPLATE.height / textHeight)
  context.font = `italic bold ${maxSize * fit}px Arial, sans-serif`
  const fitted = context.measureText(caption)
  context.fillText(
    caption,
    NAMEPLATE.x + (fitted.actualBoundingBoxLeft - fitted.actualBoundingBoxRight) / 2,
    NAMEPLATE.y + (fitted.actualBoundingBoxAscent - fitted.actualBoundingBoxDescent) / 2,
  )
  return true
}

export default function MyChoicePage() {
  const [design, setDesign] = useState(DESIGNS[0])
  const [artwork, setArtwork] = useState(null)
  const [designError, setDesignError] = useState('')
  const [photo, setPhoto] = useState(null)
  const [photoLoading, setPhotoLoading] = useState(false)
  const [photoError, setPhotoError] = useState('')
  const [text, setText] = useState('')
  const [framing, setFraming] = useState(photoFraming)
  const [exporting, setExporting] = useState(false)
  const [exportError, setExportError] = useState('')
  const canvasRef = useRef(null)
  const portraitLayer = useRef(null)
  const photoRequest = useRef(0)
  const activeArtwork = artwork?.design === design ? artwork : null
  const caption = text.trim()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    let current = true
    setDesignError('')
    Promise.all([loadImage(design.sample), loadImage(design.background)]).then(([sample, background]) => {
      if (current) setArtwork({ design, sample, background })
    }).catch(() => {
      if (current) setDesignError('This design could not load. Try switching designs or refreshing the page.')
    })
    return () => { current = false }
  }, [design])

  useEffect(() => () => { photoRequest.current += 1 }, [])

  useLayoutEffect(() => {
    if (!activeArtwork) return
    if (photo && !portraitLayer.current) {
      const layer = document.createElement('canvas')
      layer.width = PORTRAIT.width
      layer.height = PORTRAIT.height
      portraitLayer.current = layer
    }
    drawPreview(canvasRef.current, activeArtwork, photo, caption, framing, portraitLayer.current)
  }, [activeArtwork, photo, caption, framing])

  async function choosePhoto(event) {
    const input = event.currentTarget
    const file = input.files[0]
    if (!file) return

    const request = ++photoRequest.current
    setPhoto(null)
    setPhotoError('')
    setExportError('')
    setPhotoLoading(false)
    if ((file.type && !PHOTO_TYPES.includes(file.type)) || file.size > MAX_PHOTO_SIZE) {
      setPhotoError('Choose a JPG, PNG, or WebP photo up to 20 MB.')
      input.value = ''
      return
    }

    setPhotoLoading(true)
    const url = URL.createObjectURL(file)
    try {
      const image = await loadImage(url)
      if (request !== photoRequest.current) return
      setPhoto(image)
      setFraming(automaticFraming(image))
    } catch {
      if (request !== photoRequest.current) return
      setPhotoError('This photo could not be opened. Try another JPG, PNG, or WebP file.')
      input.value = ''
    } finally {
      URL.revokeObjectURL(url)
      if (request === photoRequest.current) setPhotoLoading(false)
    }
  }

  async function download(event) {
    event.preventDefault()
    if (!activeArtwork || !photo || !caption || exporting) return

    setExportError('')
    setExporting(true)
    try {
      const canvas = canvasRef.current
      if (!drawPreview(canvas, activeArtwork, photo, caption, framing, portraitLayer.current)) {
        throw new Error('Canvas unavailable')
      }
      const image = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
      if (!image) throw new Error('Image export failed')

      const url = URL.createObjectURL(image)
      const link = document.createElement('a')
      link.href = url
      link.download = `rtifn-mychoice-${design.id}.png`
      document.body.appendChild(link)
      link.click()
      link.remove()
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    } catch {
      setExportError('The picture could not be downloaded. Please try again.')
    } finally {
      setExporting(false)
    }
  }

  function updateFraming(event) {
    const { name, value } = event.currentTarget
    setFraming(previous => ({ ...previous, [name]: Number(value) }))
  }

  return (
    <>
      <header className="page-banner">
        <h1 className="font-display text-4xl font-black text-white md:text-5xl">MyChoice</h1>
        <p className="mx-auto mt-3 max-w-xl text-lg text-green-100">Create a display picture with your photo and a name or short message.</p>
      </header>

      <div className="mychoice-workspace">
        <form className="mychoice-grid" onSubmit={download}>
          <div className="mychoice-panel mychoice-fields">
            <fieldset className="mychoice-designs">
              <legend>Choose a design</legend>
              <div className="mychoice-options">
                {DESIGNS.map(option => (
                  <label className="mychoice-option" key={option.id}>
                    <input
                      type="radio"
                      name="design"
                      value={option.id}
                      checked={design === option}
                      onChange={() => { setDesign(option); setExportError('') }}
                    />
                    <span className="mychoice-option-card">
                      <img src={option.sample} width={ARTWORK_SIZE.width} height={ARTWORK_SIZE.height} alt="" />
                      <span>{option.label}</span>
                    </span>
                  </label>
                ))}
              </div>
            </fieldset>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-gray-800" htmlFor="mychoice-photo">Your photo</label>
              <input
                id="mychoice-photo"
                className="input-field mychoice-file"
                type="file"
                accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
                onChange={choosePhoto}
                aria-describedby={photoError ? 'mychoice-photo-help mychoice-photo-error' : 'mychoice-photo-help'}
                aria-invalid={photoError ? true : undefined}
              />
              <p className="mychoice-hint" id="mychoice-photo-help">JPG, PNG, or WebP up to 20 MB.</p>
              {photoLoading && <p className="mychoice-hint" role="status">Opening your photo…</p>}
              {photoError && <p className="mychoice-error" id="mychoice-photo-error" role="alert">{photoError}</p>}
            </div>

            <div>
              <label className="mb-1.5 block text-sm font-semibold text-gray-800" htmlFor="mychoice-text">Name or short message</label>
              <input
                id="mychoice-text"
                className="input-field"
                type="text"
                maxLength={44}
                required
                value={text}
                onChange={event => { setText(event.target.value); setExportError('') }}
                placeholder="Enter the text to put on your picture"
                aria-describedby="mychoice-text-help"
              />
              <p className="mychoice-hint" id="mychoice-text-help">Up to 44 characters.</p>
            </div>

            <p className="mychoice-privacy">
              <FiLock size={16} aria-hidden="true" />
              Your photo and text stay on your device.
            </p>
          </div>

          <div className="mychoice-panel mychoice-preview">
            <h2>Live preview</h2>
            <div className="mychoice-stage">
              <canvas
                ref={canvasRef}
                width={ARTWORK_SIZE.width}
                height={ARTWORK_SIZE.height}
                className={activeArtwork ? undefined : 'mychoice-canvas-loading'}
                role="img"
                aria-label={`${design.label} design${caption ? ` with the text ${caption}` : ''}`}
              />
              {!activeArtwork && <p role={designError ? 'alert' : 'status'}>{designError || 'Loading design…'}</p>}
            </div>

            {photo && (
              <fieldset className="mychoice-framing">
                <legend>Adjust your photo</legend>
                <button type="button" className="mychoice-reset" onClick={() => setFraming(automaticFraming(photo))}>Reset</button>
                <label className="mychoice-whole">
                  <input
                    type="checkbox"
                    checked={framing.wholePhoto}
                    onChange={event => setFraming(photoFraming(event.target.checked))}
                  />
                  <span>Fit whole photo</span>
                </label>
                <label>
                  <span>Zoom</span>
                  <input type="range" name="zoom" min={100} max={250} value={framing.zoom} onChange={updateFraming} />
                </label>
                <label>
                  <span>Left / right</span>
                  <input type="range" name="horizontal" min={-100} max={100} value={framing.horizontal} onChange={updateFraming} />
                </label>
                <label>
                  <span>Up / down</span>
                  <input type="range" name="vertical" min={-100} max={100} value={framing.vertical} onChange={updateFraming} />
                </label>
              </fieldset>
            )}

            <button
              type="submit"
              className="btn-green mychoice-download"
              disabled={!activeArtwork || !photo || !caption || exporting}
            >
              <FiDownload size={19} aria-hidden="true" />
              {exporting ? 'Preparing picture…' : 'Download PNG'}
            </button>
            {exportError && <p className="mychoice-error" role="alert">{exportError}</p>}
          </div>
        </form>
      </div>
    </>
  )
}
