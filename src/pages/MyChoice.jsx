import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { FiDownload, FiLock } from 'react-icons/fi'
import awaLoKan from '../assets/mychoice/awa-lo-kan.webp'
import factCheck from '../assets/mychoice/fact-check.webp'
import myVote from '../assets/mychoice/my-vote.webp'
import './MyChoice.css'

const sharedLayout = {
  width: 1061,
  height: 1280,
  portrait: { x: 530.5, y: 744, radiusX: 323, radiusY: 323, rim: 9, fill: '#f4f8f3' },
  nameplate: { x: 531, y: 1148, width: 545, height: 55 },
}

const DESIGNS = [
  {
    id: 'awa-lo-kan',
    label: 'Àwa Ló Kàn',
    image: awaLoKan,
    layout: {
      width: 1165,
      height: 1350,
      portrait: { x: 579, y: 799, radiusX: 328, radiusY: 298 },
      nameplate: { x: 584, y: 1177, width: 555, height: 55 },
    },
  },
  { id: 'fact-check', label: 'Fact Check', image: factCheck, layout: sharedLayout },
  { id: 'my-vote', label: 'My Choice, My Vote', image: myVote, layout: sharedLayout },
]

const sharedPortrait = sharedLayout.portrait
const thumbnailCircle = {
  left: `${sharedPortrait.x / sharedLayout.width * 100}%`,
  top: `${sharedPortrait.y / sharedLayout.height * 100}%`,
  width: `${2 * (sharedPortrait.radiusX + sharedPortrait.rim) / sharedLayout.width * 100}%`,
  background: sharedPortrait.fill,
}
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

function drawPortrait(context, area, photo, framing) {
  const { x, y, radiusX, radiusY, rim, fill } = area
  if (rim) {
    context.beginPath()
    context.ellipse(x, y, radiusX + rim, radiusY + rim, 0, 0, Math.PI * 2)
    context.fillStyle = '#fff'
    context.fill()
  }
  context.beginPath()
  context.ellipse(x, y, radiusX, radiusY, 0, 0, Math.PI * 2)
  if (fill) {
    context.fillStyle = fill
    context.fill()
  }
  if (!photo) return

  const frameWidth = radiusX * 2
  const frameHeight = radiusY * 2
  const { naturalWidth, naturalHeight } = photo
  // Measure the diagonal relative to both axes so all four corners stay inside the frame.
  const scale = framing.wholePhoto
    ? 1 / Math.hypot(naturalWidth / (frameWidth - 24), naturalHeight / (frameHeight - 24))
    : Math.max(frameWidth / naturalWidth, frameHeight / naturalHeight) * framing.zoom / 100
  const photoWidth = naturalWidth * scale
  const photoHeight = naturalHeight * scale
  const offsetX = Math.max(0, (photoWidth - frameWidth) / 2) * framing.horizontal / 100
  const offsetY = Math.max(0, (photoHeight - frameHeight) / 2) * framing.vertical / 100

  context.save()
  context.clip()
  context.drawImage(
    photo,
    x - photoWidth / 2 + offsetX,
    y - photoHeight / 2 + offsetY,
    photoWidth,
    photoHeight,
  )
  context.restore()
}

function drawPreview(canvas, artwork, layout, photo, text, framing) {
  const context = canvas.getContext('2d')
  if (!context) return false

  context.drawImage(artwork, 0, 0)
  drawPortrait(context, layout.portrait, photo, framing)

  const { nameplate } = layout
  const caption = text || 'YOUR NAME HERE'
  const maxSize = 55
  context.fillStyle = '#0b4419'
  context.textAlign = 'center'
  context.textBaseline = 'alphabetic'
  context.font = `italic bold ${maxSize}px Arial, sans-serif`
  const bounds = context.measureText(caption)
  const textWidth = Math.max(bounds.width, bounds.actualBoundingBoxLeft + bounds.actualBoundingBoxRight)
  const textHeight = bounds.actualBoundingBoxAscent + bounds.actualBoundingBoxDescent
  const fit = Math.min(1, nameplate.width / textWidth, nameplate.height / textHeight)
  context.font = `italic bold ${maxSize * fit}px Arial, sans-serif`
  const fitted = context.measureText(caption)
  context.fillText(
    caption,
    nameplate.x + (fitted.actualBoundingBoxLeft - fitted.actualBoundingBoxRight) / 2,
    nameplate.y + (fitted.actualBoundingBoxAscent - fitted.actualBoundingBoxDescent) / 2,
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
  const photoRequest = useRef(0)
  const activeArtwork = artwork?.design === design ? artwork.image : null
  const caption = text.trim()

  useEffect(() => {
    window.scrollTo(0, 0)
  }, [])

  useEffect(() => {
    let current = true
    setDesignError('')
    loadImage(design.image).then(image => {
      if (current) setArtwork({ design, image })
    }).catch(() => {
      if (current) setDesignError('This design could not load. Try switching designs or refreshing the page.')
    })
    return () => { current = false }
  }, [design])

  useEffect(() => () => { photoRequest.current += 1 }, [])

  useLayoutEffect(() => {
    if (activeArtwork) drawPreview(canvasRef.current, activeArtwork, design.layout, photo, caption, framing)
  }, [activeArtwork, design.layout, photo, caption, framing])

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
      if (!drawPreview(canvas, activeArtwork, design.layout, photo, caption, framing)) {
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
                      <span className="mychoice-thumbnail">
                        <img src={option.image} width={option.layout.width} height={option.layout.height} alt="" />
                        {option.layout.portrait.fill && <span className="mychoice-thumbnail-circle" style={thumbnailCircle} />}
                      </span>
                      <span className="mychoice-option-name">{option.label}</span>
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
                width={design.layout.width}
                height={design.layout.height}
                className={activeArtwork ? undefined : 'mychoice-canvas-loading'}
                role="img"
                aria-label={`${design.label} design with ${photo ? 'your photo' : 'a blank photo circle'}${caption ? ` and the text ${caption}` : ''}`}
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
                  <input type="range" name="zoom" min={100} max={250} value={framing.zoom} onChange={updateFraming} disabled={framing.wholePhoto} />
                </label>
                <label>
                  <span>Left / right</span>
                  <input type="range" name="horizontal" min={-100} max={100} value={framing.horizontal} onChange={updateFraming} disabled={framing.wholePhoto} />
                </label>
                <label>
                  <span>Up / down</span>
                  <input type="range" name="vertical" min={-100} max={100} value={framing.vertical} onChange={updateFraming} disabled={framing.wholePhoto} />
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
