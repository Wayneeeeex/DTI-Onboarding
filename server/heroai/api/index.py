import sys
import os

# Ensure parent directory is in Python path for Vercel Serverless Function entry point
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from web_api import app
