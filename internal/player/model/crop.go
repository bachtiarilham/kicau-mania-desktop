package model

type Crop struct {
	X, Y       float64
	PanX, PanY float64
	Portrait   bool
}

func CropFromZoom(percent int) Crop {
	ratio := 100 / float64(percent)
	return Crop{X: ratio, Y: ratio}
}

func (c Crop) Valid() bool {
	return c.PanX >= -1 && c.PanX <= 1 && c.PanY >= -1 && c.PanY <= 1 && c.X > 0 && c.X <= 1 && c.Y > 0 && c.Y <= 1
}
