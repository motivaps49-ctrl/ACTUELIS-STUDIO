
export function applyLocalSketchFilter(imageSrc: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = imageSrc;
    
    img.onload = () => {
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');
      if (!ctx) return reject("Canvas context not supported");

      // Maintain high resolution
      canvas.width = img.width;
      canvas.height = img.height;

      // 1. Initial Grayscale
      ctx.filter = 'grayscale(100%) contrast(1.2)';
      ctx.drawImage(img, 0, 0);
      
      const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const data = imageData.data;
      const width = canvas.width;
      const height = canvas.height;

      // 2. Sobel Edge Detection (Simplified for performance but high quality)
      const outputData = ctx.createImageData(width, height);
      for (let y = 1; y < height - 1; y++) {
        for (let x = 1; x < width - 1; x++) {
          const idx = (y * width + x) * 4;
          
          // Grayscale values of surroundings
          const p1 = data[((y-1)*width + (x-1))*4];
          const p2 = data[((y-1)*width + x)*4];
          const p3 = data[((y-1)*width + (x+1))*4];
          const p4 = data[(y*width + (x-1))*4];
          const p6 = data[(y*width + (x+1))*4];
          const p7 = data[((y+1)*width + (x-1))*4];
          const p8 = data[((y+1)*width + x)*4];
          const p9 = data[((y+1)*width + (x+1))*4];

          const gx = (p3 + 2*p6 + p9) - (p1 + 2*p4 + p7);
          const gy = (p7 + 2*p8 + p9) - (p1 + 2*p2 + p3);
          const mag = Math.sqrt(gx*gx + gy*gy);

          // Invert edge magnitude for white background, black lines
          const val = 255 - Math.min(255, mag * 0.8);
          
          outputData.data[idx] = val;
          outputData.data[idx+1] = val;
          outputData.data[idx+2] = val;
          outputData.data[idx+3] = 255;
        }
      }

      ctx.putImageData(outputData, 0, 0);

      // 3. Artistic Overlay (Pencil Texture + Grain)
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = width;
      tempCanvas.height = height;
      const tempCtx = tempCanvas.getContext('2d')!;

      // Add "Paper Texture"
      tempCtx.fillStyle = '#fff';
      tempCtx.fillRect(0, 0, width, height);

      // Draw original blurred slightly for "Depth/Shading"
      tempCtx.globalAlpha = 0.15;
      tempCtx.filter = 'grayscale(100%) blur(2px)';
      tempCtx.drawImage(img, 0, 0);

      // Blend Edge detection over the shading
      ctx.globalCompositeOperation = 'multiply';
      ctx.drawImage(tempCanvas, 0, 0);

      // Final artistic noise
      for (let i = 0; i < 15000; i++) {
        const rx = Math.random() * width;
        const ry = Math.random() * height;
        const op = Math.random() * 0.2;
        ctx.fillStyle = `rgba(0,0,0,${op})`;
        ctx.fillRect(rx, ry, 1, 1);
      }
      
      resolve(canvas.toDataURL('image/png'));
    };

    img.onerror = (err) => reject(err);
  });
}
