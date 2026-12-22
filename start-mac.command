#!/bin/bash
cd "$(dirname "$0")"
PORT=$(node -e "try{console.log(require('./config.json').port||4580)}catch(e){console.log(4580)}")
( sleep 1; open http://localhost:$PORT ) &
echo "Starting DRMA..."
node server.js
