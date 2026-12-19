package com.memoryloop.service;

import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;

import org.springframework.stereotype.Service;

import java.io.IOException;

@Service
public class PDFService {

    public String extractText(byte[] fileBytes)
        throws IOException {

        try (PDDocument document = Loader.loadPDF(fileBytes)) {

            PDFTextStripper stripper = new PDFTextStripper();

            stripper.setSortByPosition(true);

            String text = stripper.getText(document);

            return text.replace(String.valueOf((char) 0), "").trim();
        }
    }
}