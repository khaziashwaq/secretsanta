"""Print the API description, from which the web client's types are generated."""

import json
import sys

from app.main import app

json.dump(app.openapi(), sys.stdout)
