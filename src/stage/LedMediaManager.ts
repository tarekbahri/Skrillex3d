import * as THREE from 'three';

export class LedMediaManager {
  private videoEl: HTMLVideoElement | null = null;
  private texture: THREE.Texture | null = null;
  private objectUrl: string | null = null;
  private kind: 'none' | 'video' | 'image' = 'none';
  private name = '';

  public async loadMediaFile(file: File): Promise<{ kind: 'video' | 'image'; name: string }> {
    this.clearMedia();

    const url = URL.createObjectURL(file);
    this.objectUrl = url;

    if (file.type.startsWith('video/')) {
      const video = document.createElement('video');
      video.src = url;
      video.loop = true;
      video.muted = true;
      video.playsInline = true;
      video.crossOrigin = 'anonymous';

      await new Promise<void>((resolve, reject) => {
        const onReady = () => {
          cleanup();
          resolve();
        };
        const onError = () => {
          cleanup();
          reject(new Error('Could not load video format in this browser.'));
        };
        const cleanup = () => {
          video.removeEventListener('loadeddata', onReady);
          video.removeEventListener('error', onError);
        };
        video.addEventListener('loadeddata', onReady);
        video.addEventListener('error', onError);
      });

      await video.play().catch(() => {
        // Autoplay fallback handled when muted
      });

      const vTex = new THREE.VideoTexture(video);
      vTex.colorSpace = THREE.SRGBColorSpace;
      vTex.minFilter = THREE.LinearFilter;
      vTex.magFilter = THREE.LinearFilter;
      vTex.generateMipmaps = false;

      this.videoEl = video;
      this.texture = vTex;
      this.kind = 'video';
      this.name = file.name;
      return { kind: 'video', name: file.name };
    }

    if (file.type.startsWith('image/')) {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      await new Promise<void>((resolve, reject) => {
        img.onload = () => resolve();
        img.onerror = () => reject(new Error('Could not decode image file.'));
        img.src = url;
      });

      const tex = new THREE.Texture(img);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.needsUpdate = true;

      this.texture = tex;
      this.kind = 'image';
      this.name = file.name;
      return { kind: 'image', name: file.name };
    }

    URL.revokeObjectURL(url);
    this.objectUrl = null;
    throw new Error('Please upload an MP4/WebM video or image file.');
  }

  public getTexture(): THREE.Texture | null {
    return this.texture;
  }

  public getKind(): 'none' | 'video' | 'image' {
    return this.kind;
  }

  public getName(): string {
    return this.name;
  }

  public clearMedia() {
    if (this.videoEl) {
      this.videoEl.pause();
      this.videoEl.removeAttribute('src');
      this.videoEl.load();
      this.videoEl = null;
    }
    if (this.texture) {
      this.texture.dispose();
      this.texture = null;
    }
    if (this.objectUrl) {
      URL.revokeObjectURL(this.objectUrl);
      this.objectUrl = null;
    }
    this.kind = 'none';
    this.name = '';
  }

  public dispose() {
    this.clearMedia();
  }
}
