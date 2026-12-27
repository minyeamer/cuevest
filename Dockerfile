FROM node:24-alpine AS ui
WORKDIR /src
COPY package*.json tsconfig.json ./
RUN npm ci
COPY web web
RUN npm run build
FROM golang:1.26-alpine AS build
WORKDIR /src
COPY go.* ./
RUN go mod download
COPY . .
COPY --from=ui /src/dist dist
RUN CGO_ENABLED=0 go build -o /app .
FROM alpine:3.23
RUN apk add --no-cache ca-certificates curl
COPY --from=build /app /app
USER 65532
ENTRYPOINT ["/app"]
