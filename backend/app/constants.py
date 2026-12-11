SPECIALTIES = [
    "General Physician",
    "Cardiologist",
    "Dermatologist",
    "Pediatrician",
    "Gynecologist",
    "Orthopedic Surgeon",
    "ENT Specialist",
    "Neurologist",
    "Psychiatrist",
    "Gastroenterologist",
    "Eye Specialist",
    "Dentist",
    "Urologist",
    "Radiologist",
]

# Common symptoms and the specialty that usually sees them first
SYMPTOMS = {
    "Fever": "General Physician",
    "Cough and flu": "General Physician",
    "Chest pain": "Cardiologist",
    "High blood pressure": "Cardiologist",
    "Skin rash": "Dermatologist",
    "Acne": "Dermatologist",
    "Child fever or illness": "Pediatrician",
    "Pregnancy care": "Gynecologist",
    "Joint pain": "Orthopedic Surgeon",
    "Back pain": "Orthopedic Surgeon",
    "Ear or throat pain": "ENT Specialist",
    "Headache or migraine": "Neurologist",
    "Anxiety or low mood": "Psychiatrist",
    "Stomach pain": "Gastroenterologist",
    "Blurred vision": "Eye Specialist",
    "Toothache": "Dentist",
    "Urinary problems": "Urologist",
    "Kidney stones": "Urologist",
}

# The platform runs in Karachi only for now, so every doctor profile is in this city
CITY = "Karachi"

# Index matches availability.day_of_week (0 = Monday)
DAY_NAMES = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"]

SLOT_LENGTHS = [15, 20, 30, 45, 60]

# A medicine order moves through these stages in order, one at a time
ORDER_STAGES = ["confirmed", "preparing", "out_for_delivery", "delivered"]

# Prescriptions and licence certificates: photos or PDFs up to 5 MB
PRESCRIPTION_MAX_BYTES = 5 * 1024 * 1024

# Used by seed.py and the "Explore the patient demo" link
DEMO_PATIENT_EMAIL = "ahmed.raza@example.com"

# Profile photos and medicine photos
IMAGE_MAX_BYTES = 2 * 1024 * 1024
