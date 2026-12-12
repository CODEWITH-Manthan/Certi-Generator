import io
import json
from contextlib import asynccontextmanager
import logging
from zipfile import ZipFile, BadZipFile
import pandas as pd
# pyrefly: ignore [missing-import]
from fastapi import FastAPI, UploadFile, File, Form, HTTPException, Response, Depends, Header
# pyrefly: ignore [missing-import]
from fastapi.middleware.cors import CORSMiddleware
# pyrefly: ignore [missing-import]      
from app.services.generator import download_required_fonts, generate_certificates_zip


# Set up logging
logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

@asynccontextmanager
async def lifespan(app: FastAPI):
    download_required_fonts()
    yield


app = FastAPI(title="Certificate Generator API", version="1.0.0", lifespan=lifespan)

import os
import hmac
from pathlib import Path
from dotenv import load_dotenv

load_dotenv(Path(__file__).resolve().parents[1] / ".env")

# CORS Middleware config
allowed_origins_env = os.getenv("ALLOWED_ORIGINS", "*")
allowed_origins = [origin.strip() for origin in allowed_origins_env.split(",")] if allowed_origins_env != "*" else ["*"]

app.add_middleware(
    CORSMiddleware,
    allow_origins=allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

BACKEND_API_KEY = os.getenv("BACKEND_API_KEY")

async def verify_api_key(x_api_key: str = Header(None)):
    if not BACKEND_API_KEY:
        raise HTTPException(status_code=503, detail="Certificate service is not configured")
    if not x_api_key or not hmac.compare_digest(x_api_key, BACKEND_API_KEY):
        raise HTTPException(status_code=401, detail="Invalid or missing API Key")

@app.get("/health")
def health():
    if not BACKEND_API_KEY:
        raise HTTPException(status_code=503, detail="Service is not configured")
    return {"status": "ok"}


@app.post("/api/parse-excel", dependencies=[Depends(verify_api_key)])
def parse_excel(excel: UploadFile = File(...)):
    """
    Parses Excel spreadsheet in memory and returns columns and all row data as JSON.
    Does not save anything to disk.
    """
    # Verify extension
    if not (excel.filename or "").lower().endswith(".xlsx"):
        raise HTTPException(status_code=400, detail="Only .xlsx Excel spreadsheets are supported.")
    
    try:
        content = excel.file.read(10 * 1024 * 1024 + 1)
        if len(content) > 10 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="The workbook exceeds 10 MiB")
        with ZipFile(io.BytesIO(content)) as archive:
            if sum(entry.file_size for entry in archive.infolist()) > 64 * 1024 * 1024:
                raise HTTPException(status_code=413, detail="The expanded workbook exceeds 64 MiB")
        df = pd.read_excel(io.BytesIO(content), dtype=str).fillna("") # Load all rows
        df.columns = df.columns.map(str)
        columns = df.columns.tolist()
        data = df.to_dict(orient='records')
        sample_data = data[0] if len(data) > 0 else {}
        return {"columns": columns, "data": data, "sample_data": sample_data}
    except HTTPException:
        raise
    except (ValueError, BadZipFile, KeyError):
        raise HTTPException(status_code=400, detail="Could not read this Excel workbook")

@app.post("/api/generate", dependencies=[Depends(verify_api_key)])
def generate_certificates(
    template: UploadFile = File(...),
    excel_data: str = Form(...), # Sent as a serialized JSON string containing list of dicts
    mapping: str = Form(...) # Sent as a serialized JSON string
):
    """
    Receives graphic template, spreadsheet database, and layout mappings.
    Draws certificates in memory, compiles PDFs into a ZIP archive, and streams the download.
    """
    # 1. Validations
    if not (template.filename or "").lower().endswith((".png", ".jpg", ".jpeg")):
        raise HTTPException(status_code=400, detail="Template must be a PNG or JPG graphic.")

    try:
        mapping_dict = json.loads(mapping)
        data_list = json.loads(excel_data)
    except Exception as e:
        logger.error(f"Invalid JSON payload: {e}")
        raise HTTPException(status_code=400, detail="Payloads must be valid JSON strings.")

    try:
        template_bytes = template.file.read(5 * 1024 * 1024 + 1)
        if len(template_bytes) > 5 * 1024 * 1024:
            raise HTTPException(status_code=413, detail="The template exceeds 5 MiB")
        
        # 2. Run Generation Service
        zip_data = generate_certificates_zip(
            template_bytes=template_bytes,
            excel_data=data_list,
            mapping_config=mapping_dict
        )
        
        # 3. Stream ZIP back as inline attachment response
        return Response(
            content=zip_data,
            media_type="application/zip",
            headers={
                "Content-Disposition": "attachment; filename=certificates.zip"
            }
        )

    except HTTPException:
        raise
    except ValueError as val_err:
        # User error or formatting failures
        logger.error(f"Validation error during generation: {val_err}")
        raise HTTPException(status_code=400, detail=str(val_err))
    except Exception as err:
        # Unexpected server runtime failures
        logger.error(f"Internal generation error: {err}")
        raise HTTPException(status_code=500, detail="Certificate generation failed")
