package bindings

import (
	"errors"
	"strings"
)

type superadminCredentials struct {
	CloudURL string `json:"cloud_url"`
	Email    string `json:"email"`
	Password string `json:"password"`
}

func (d *Desktop) SuperadminAutofill() (superadminCredentials, error) {
	var saved superadminCredentials
	if err := d.container.Store.Load("superadmin-autofill.bin", &saved, true); err != nil {
		return superadminCredentials{}, errors.New("Autofill Superadmin belum disiapkan di profil Windows ini.")
	}
	configured := strings.TrimSuffix(strings.TrimRight(d.container.ConfigUC.GetConfig().CloudURL, "/"), "/api/v1")
	if saved.CloudURL != configured || saved.Email == "" || saved.Password == "" {
		return superadminCredentials{}, errors.New("Autofill Superadmin tidak tersedia untuk server ini.")
	}
	return saved, nil
}

func (d *Desktop) Login(email, password string) (map[string]any, error) {
	return d.container.AuthUC.Login(d.ctx, email, password)
}

func (d *Desktop) Logout() error {
	return d.container.AuthUC.Logout(d.ctx)
}

func (d *Desktop) Cloud(path string) (any, error) {
	return d.container.AuthUC.Cloud(d.ctx, path)
}

func (d *Desktop) RoundAction(arenaID, roundID, action, expectedStatus string) (any, error) {
	return d.container.AuthUC.RoundAction(d.ctx, arenaID, roundID, action, expectedStatus)
}

func (d *Desktop) Revoke(engineID string) error {
	return d.container.AuthUC.Revoke(d.ctx, engineID)
}
