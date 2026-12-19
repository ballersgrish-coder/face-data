import * as faceapi from 'face-api.js'

const MODEL_URL = 'https://raw.githubusercontent.com/justadudewhohacks/face-api.js/master/weights'
let loading

export function loadFaceModels() {
  if (!loading) loading = Promise.all([
    faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]).catch((error) => { loading = null; throw error })
  return loading
}

export async function getDescriptor(source) {
  const result = await faceapi.detectSingleFace(source, new faceapi.TinyFaceDetectorOptions({ inputSize: 416, scoreThreshold: 0.45 }))
    .withFaceLandmarks().withFaceDescriptor()
  return result ? Array.from(result.descriptor) : null
}

export function compareDescriptors(a, b) {
  let sum = 0
  for (let i = 0; i < 128; i += 1) sum += (a[i] - b[i]) ** 2
  return Math.sqrt(sum)
}
