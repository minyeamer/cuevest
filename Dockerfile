FROM node:24-alpine AS ui
WORKDIR /src
COPY package*.json tsconfig.json ./
RUN npm ci
COPY web/src web/src
COPY web/static/index.html web/static/
RUN npm run build
FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.* ./
RUN go mod download
COPY cmd cmd
COPY internal internal
COPY web/embed.go web/
COPY --from=ui /src/web/static web/static
RUN CGO_ENABLED=0 go build -o /app ./cmd/cuevest
FROM alpine:3.23
RUN apk add --no-cache ca-certificates curl
COPY --from=build /app /app
USER 65532
ENTRYPOINT ["/app"]
