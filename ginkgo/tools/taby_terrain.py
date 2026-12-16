"""Run with Python, rasterio and numpy, passing Lantmäteriet's m659_67.tif.
Store just the Erikslund crop as little-endian centimetres (RH 2000).
© Lantmäteriet, Markhöjdmodell Nedladdning, CC BY 4.0.
"""
import sys
from pathlib import Path
import numpy as np
import rasterio
from rasterio.windows import Window

with rasterio.open(sys.argv[1]) as src:
    assert src.crs.to_epsg() == 5845 and src.res == (1, 1)
    col, row = ~src.transform * (672450, 6595700)
    heights = src.read(1, window=Window(col, row, 1000, 700))
    assert heights.shape == (700, 1000) and 0 < heights.min() < heights.max() < 655
    np.rint(heights * 100).astype('<u2').tofile(Path(__file__).resolve().parents[1] / 'src/taby.bin')
