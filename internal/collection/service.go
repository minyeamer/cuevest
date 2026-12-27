package collection

import (
	"cuevest/internal/platform/store"
)

type Service struct {
	db      store.DB
	workers []chan struct{}
}

func New(db store.DB) *Service { return &Service{db: db} }
