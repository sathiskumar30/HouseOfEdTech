"use client"

import type React from "react"

import { useState, useRef } from "react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  Calendar, Clock, User, Search,
  Plus, Brain, AlertTriangle, CheckCircle2,
  Sparkles, Camera, X, Upload, Loader2,
  Mail, Linkedin, Github, ExternalLink, UserCircle,
} from "lucide-react"
import { generateText } from "ai"
import { toast } from "@/hooks/use-toast"
import { Toaster } from "@/components/ui/toaster"
import { analyzeItem } from "./actions/analyze"
import { createPerplexity } from "@ai-sdk/perplexity"

interface BorrowedItem {
  id: string
  name: string
  borrower: string
  borrowerContact: string
  dateBorrowed: string
  expectedReturn: string
  category: string
  description: string
  status: "active" | "overdue" | "returned"
  aiPredictedReturn?: string
  riskScore?: number
  image?: string
}

export default function BorrowedItemsTracker() {
  const [items, setItems] = useState<BorrowedItem[]>([
    {
      id: "1",
      name: "Pen Drive",
      borrower: "John Wick",
      borrowerContact: "+91 9487654321",
      dateBorrowed: "2025-9-24",
      expectedReturn: "2025-10-4",
      category: "Photography",
      description: "Borrowed Sandisk 16GB Pendrive for Booting Kali Linux in my Laptop",
      status: "active",
      aiPredictedReturn: "2025-10-12",
      riskScore: 25,
    },
  ])


  const [searchTerm, setSearchTerm] = useState("")
  const [isAddDialogOpen, setIsAddDialogOpen] = useState(false)
  const [isAnalyzingImage, setIsAnalyzingImage] = useState(false)
  const [showCamera, setShowCamera] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [newItem, setNewItem] = useState({
    name: "",
    borrower: "",
    borrowerContact: "",
    expectedReturn: "",
    category: "",
    description: "",
    image: "",
  })
  const [isUploading, setIsUploading] = useState(false);
  const [isAdding, setIsAdding] = useState(false);



  const perplexity = createPerplexity({
    apiKey: process.env.NEXT_PUBLIC_PERPLEXITY_API_KEY!,
  });


  const analyzeImageWithAI = async (fileOrUrl: File | string) => {
    setIsAnalyzingImage(true)
    try {
      let imageUrl = typeof fileOrUrl === "string" ? fileOrUrl : ""

      // If File, upload first
      if (fileOrUrl instanceof File) {
        setIsUploading(true)
        const formData = new FormData()
        formData.append("file", fileOrUrl)
        const uploadRes = await fetch("/api/upload", { method: "POST", body: formData })
        const data = await uploadRes.json()
        setIsUploading(false)
        if (!data.url) throw new Error("Image upload failed")
        imageUrl = data.url
      }

      // Prompt Perplexity with image URL
      const { text: analysis } = await generateText({
        model: perplexity("sonar-pro"),
        prompt: `
          Analyze this image: ${imageUrl}
          Identify the main object/item.
          Return only JSON:
          {
            "name": "specific item name",
            "category": "Electronics | Tools | Books | Photography | Sports | Other",
            "description": "brief description including brand/model if visible"
          }
        `,
      })

      let aiData = { name: "Unknown Item", category: "Other", description: "" }
      try {
        aiData = JSON.parse(analysis)
      } catch {
        console.log("[AI] Analysis parsing failed, using defaults")
      }

      setNewItem((prev) => ({
        ...prev,
        name: aiData.name || prev.name,
        category: aiData.category || prev.category,
        description: aiData.description || prev.description,
        image: imageUrl,
      }))

      toast({
        title: "AI Analysis Complete",
        description: `Identified: ${aiData.name}`,
      })
    } catch (error) {
      console.error("Error analyzing image:", error)
      toast({
        title: "Analysis Failed",
        description: "Could not analyze the image. Fill in details manually.",
        variant: "destructive",
      })
    } finally {
      setIsAnalyzingImage(false)
    }
  }


  const handleImageUpload = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]
    if (!file) return
    if (file.size > 5 * 1024 * 1024) {
      toast({ title: "File Too Large", description: "Max 5MB.", variant: "destructive" })
      return
    }
    await analyzeImageWithAI(file)
  }


  const startCamera = async () => {
    try {
      setShowCamera(true);

      await new Promise((resolve) => setTimeout(resolve, 100));


      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }, // back camera
        audio: false,
      });
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        // Some browsers need this call after srcObject is set
        await videoRef.current.play().catch((err) => {
          console.error("Video play failed:", err);
        });
      }
      setStream(mediaStream);
    } catch (err) {
      console.error("Camera error:", err);
      toast({
        title: "Camera Denied",
        description: "Allow camera access.",
        variant: "destructive",
      });
    }
  };

  const capturePhoto = async () => {
    if (!videoRef.current || !canvasRef.current) return
    const canvas = canvasRef.current
    const video = videoRef.current
    canvas.width = video.videoWidth
    canvas.height = video.videoHeight
    const ctx = canvas.getContext("2d")
    if (!ctx) return
    ctx.drawImage(video, 0, 0)
    canvas.toBlob(async (blob) => {
      if (!blob) return
      const file = new File([blob], "captured.jpg", { type: "image/jpeg" })
      stopCamera()
      await analyzeImageWithAI(file)
    }, "image/jpeg", 0.8)
  }


  const stopCamera = () => {
    stream?.getTracks().forEach((track) => track.stop())
    setStream(null)
    setShowCamera(false)
  }

  const removeImage = () => setNewItem({ ...newItem, image: "" })

  const handleAddItem = async () => {
    // Check required fields
    if (!newItem.name || !newItem.borrower || !newItem.expectedReturn) {
      toast({
        title: "Missing Info",
        description: "Please fill all required fields",
        variant: "destructive",
      });
      return;
    }

    setIsAdding(true);

    try {
      // Call AI function to analyze item (risk, predicted return, etc.)
      const aiAnalysis = await analyzeItem(newItem);

      // Default AI data in case parsing fails
      let aiData = {
        riskScore: 30,
        predictedReturn: newItem.expectedReturn,
        insights: "Standard risk assessment",
      };

      try {
        aiData = JSON.parse(aiAnalysis);
      } catch {
        // If AI parsing fails, use default values
        console.log("[handleAddItem] AI analysis parsing failed, using defaults");
      }

      // Create the new BorrowedItem object
      const item: BorrowedItem = {
        id: Date.now().toString(),
        ...newItem,
        dateBorrowed: new Date().toISOString().split("T")[0],
        status: "active",
        aiPredictedReturn: aiData.predictedReturn,
        riskScore: aiData.riskScore,
      };

      // Update state
      setItems([...items, item]);
      setNewItem({
        name: "",
        borrower: "",
        borrowerContact: "",
        expectedReturn: "",
        category: "",
        description: "",
        image: "",
      });
      setIsAddDialogOpen(false);

      // Show success toast
      toast({
        title: "Item Added",
        description: `${item.name} added. Risk Score: ${aiData.riskScore}%`,
      });
    } catch {
      // Show error toast if anything fails
      toast({
        title: "Error",
        description: "Failed to add item",
        variant: "destructive",
      });
    } finally {
      setIsAdding(false);
    }
  };




  const filteredItems = items.filter(
    (item) =>
      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.borrower.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.category.toLowerCase().includes(searchTerm.toLowerCase()),
  )

  const activeItems = items.filter((item) => item.status === "active")
  const overdueItems = items.filter((item) => item.status === "overdue")
  const returnedItems = items.filter((item) => item.status === "returned")


  const getStatusColor = (status: string) => {
    switch (status) {
      case "active":
        return "bg-blue-500/20 text-blue-400 border-blue-500/30"
      case "overdue":
        return "bg-red-500/20 text-red-400 border-red-500/30"
      case "returned":
        return "bg-green-500/20 text-green-400 border-green-500/30"
      default:
        return "bg-gray-500/20 text-gray-400 border-gray-500/30"
    }
  }

  const getRiskColor = (score: number) => {
    if (score >= 70) return "text-red-400"
    if (score >= 40) return "text-yellow-400"
    return "text-green-400"
  }

  interface propsType {
    value: string
  }


  const ReturnNoDataFoundComponent = ({ value }: propsType) => {
    return (
      <div className="flex flex-col items-center justify-center py-20 text-gray-500">
        <svg xmlns="http://www.w3.org/2000/svg"
          className="h-16 w-16 text-gray-400" fill="none"
          viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
          <path strokeLinecap="round" strokeLinejoin="round"
            d="M3 7.5A1.5 1.5 0 014.5 6h5.379a1.5 1.5 0 011.06.44l1.122 1.12a1.5 1.5 0 001.06.44h6.379A1.5 1.5 0 0121 9.5v8.5A1.5 1.5 0 0119.5 19h-15A1.5 1.5 0 013 17.5V7.5z" />
        </svg>
        <h2 className="text-lg font-semibold">No {value} Data Found</h2>
        <p className="text-sm text-gray-400 mt-1">
          Try adding something to see it here.
        </p>
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-black text-white">



      {/* Header */}
      <div className="border-b border-gray-800 bg-black/50 backdrop-blur-sm sticky top-0 z-50">
        <div className="container mx-auto px-6 py-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center space-x-3">
              <div className="w-8 h-8 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
                <Brain className="w-5 h-5 text-white" />
              </div>
              <div>
                <h1 className="text-2xl font-bold bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent">
                  Borrowed Items Tracker
                </h1>
                <p className="text-sm text-gray-400">AI-powered item management</p>
              </div>
            </div>
            <div className="flex space-x-2">

              <Dialog open={isAddDialogOpen} onOpenChange={setIsAddDialogOpen}>
                <DialogTrigger asChild>
                  <Button className="bg-blue-600 hover:bg-blue-700 text-white">
                    <Plus className="w-4 h-4 mr-2" />
                    Add Item
                  </Button>
                </DialogTrigger>
                <DialogContent className="bg-gray-900 border-gray-700 text-white max-w-2xl max-h-[90vh] w-[95vw] sm:w-full flex flex-col">
                  <DialogHeader className="flex-shrink-0">
                    <DialogTitle className="flex items-center space-x-2">
                      <Sparkles className="w-5 h-5 text-blue-400" />
                      <span>Add New Borrowed Item</span>
                    </DialogTitle>
                    <DialogDescription className="text-gray-400">
                      Take a photo or upload an image - AI will automatically identify the item
                    </DialogDescription>
                  </DialogHeader>
                  <div className="space-y-4 overflow-y-auto flex-1 pr-2">
                    <div className="space-y-2">
                      <Label htmlFor="name">Item Name *</Label>
                      <Input
                        id="name"
                        value={newItem.name}
                        onChange={(e) => setNewItem({ ...newItem, name: e.target.value })}
                        className="bg-gray-800 border-gray-600 text-white"
                        placeholder="e.g., MacBook Pro, Camera Lens"
                      />
                    </div>

                    <div>
                      <Label htmlFor="image">Item Photo (AI Recognition)</Label>
                      <div className="mt-2">
                        {showCamera ? (
                          <div className="space-y-4">
                            <div className="relative">
                              <video
                                ref={videoRef}
                                autoPlay
                                playsInline
                                muted
                                className="w-full max-w-md rounded-lg border border-gray-600"
                              />
                              <canvas ref={canvasRef} className="hidden" />
                            </div>
                            <div className="flex space-x-2">
                              <Button onClick={capturePhoto} className="bg-blue-600 hover:bg-blue-700">
                                <Camera className="w-4 h-4 mr-2" />
                                Capture Photo
                              </Button>
                              <Button onClick={stopCamera} variant="outline" className="border-gray-600 bg-transparent">
                                Cancel
                              </Button>
                            </div>
                          </div>
                        ) : newItem.image ? (
                          <div className="space-y-4">
                            <div className="relative inline-block">
                              <img
                                src={newItem.image || "/placeholder.svg"}
                                alt="Item preview"
                                className="w-48 h-48 object-cover rounded-lg border border-gray-600"
                              />
                              <Button
                                type="button"
                                size="sm"
                                variant="destructive"
                                className="absolute -top-2 -right-2 w-6 h-6 rounded-full p-0"
                                onClick={removeImage}
                              >
                                <X className="w-3 h-3" />
                              </Button>
                            </div>
                            {isAnalyzingImage && (
                              <div className="flex items-center space-x-2 text-blue-400">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span className="text-sm">AI is analyzing the image...</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-4">
                            <div className="grid grid-cols-2 gap-4">
                              <Button
                                type="button"
                                onClick={startCamera}
                                className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-gray-600 bg-transparent hover:border-gray-500 hover:bg-gray-800/50"
                              >
                                <Camera className="w-8 h-8 text-blue-400 mb-2" />
                                <span className="text-sm text-gray-300">Take Photo</span>
                                <span className="text-xs text-gray-400">AI Recognition</span>
                              </Button>

                              <label
                                htmlFor="image-upload"
                                className="flex flex-col items-center justify-center h-32 border-2 border-dashed border-gray-600 rounded-lg cursor-pointer hover:border-gray-500 hover:bg-gray-800/50 transition-colors"
                              >
                                <Upload className="w-8 h-8 text-green-400 mb-2" />
                                <span className="text-sm text-gray-300">Upload File</span>
                                <span className="text-xs text-gray-400">AI Recognition</span>
                              </label>
                              <input
                                id="image-upload"
                                type="file"
                                accept="image/*"
                                onChange={handleImageUpload}
                                className="hidden"
                              />
                            </div>
                            {isUploading && (
                              <div className="flex items-center space-x-2 text-green-400 mt-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span className="text-sm">Uploading image...</span>
                              </div>
                            )}

                            {isAnalyzingImage ? (
                              <div className="flex items-center space-x-2 text-blue-400 mt-2">
                                <Loader2 className="w-4 h-4 animate-spin" />
                                <span className="text-sm">AI is analyzing the image...</span>
                              </div>
                            ) : (

                              <div className="text-sm text-gray-400 bg-gray-800/50 p-3 rounded-lg">
                                <p className="font-medium text-blue-400 mb-1">✨ AI-Powered Recognition</p>
                                <p>• Automatically identifies items from photos</p>
                                <p>• Suggests category and description</p>
                                <p>• Max size: 5MB • Formats: JPG, PNG, GIF</p>
                              </div>
                            )
                            }
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="borrower">Borrower Name *</Label>
                        <Input
                          id="borrower"
                          value={newItem.borrower}
                          onChange={(e) => setNewItem({ ...newItem, borrower: e.target.value })}
                          className="bg-gray-800 border-gray-600 text-white"
                          placeholder="Full name"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="contact">Contact Info</Label>
                        <Input
                          id="contact"
                          value={newItem.borrowerContact}
                          onChange={(e) => setNewItem({ ...newItem, borrowerContact: e.target.value })}
                          className="bg-gray-800 border-gray-600 text-white"
                          placeholder="Email or phone"
                        />
                      </div>
                    </div>
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="return-date">Expected Return *</Label>
                        <Input
                          id="return-date"
                          type="date"
                          value={newItem.expectedReturn}
                          onChange={(e) => setNewItem({ ...newItem, expectedReturn: e.target.value })}
                          className="bg-gray-800 border-gray-600 text-white"
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="category">Category</Label>
                        <Select
                          value={newItem.category}
                          onValueChange={(value) => setNewItem({ ...newItem, category: value })}
                        >
                          <SelectTrigger className="bg-gray-800 border-gray-600 text-white">
                            <SelectValue placeholder="Select category" />
                          </SelectTrigger>
                          <SelectContent className="bg-red-50 border-gray-600">
                            <SelectItem value="Electronics">Electronics</SelectItem>
                            <SelectItem value="Tools">Tools</SelectItem>
                            <SelectItem value="Books">Books</SelectItem>
                            <SelectItem value="Photography">Photography</SelectItem>
                            <SelectItem value="Sports">Sports</SelectItem>
                            <SelectItem value="Other">Other</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="description">Description</Label>
                      <Textarea
                        id="description"
                        value={newItem.description}
                        onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                        className="bg-gray-800 border-gray-600 text-white"
                        placeholder="Additional details about the item"
                      />
                    </div>
                  </div>
                  {isAdding && (
                    <div className="flex flex-col items-center justify-center py-6 text-gray-400">
                      <svg
                        className="animate-spin h-8 w-8 text-blue-500 mb-2"
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                      >
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        ></circle>
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8v4a4 4 0 00-4 4H4z"
                        ></path>
                      </svg>
                      <p className="text-sm">Analyzing item with AI...</p>
                    </div>
                  )}

                  <div className="flex-shrink-0 pt-4 border-t border-gray-700">
                    <Button
                      onClick={handleAddItem}
                      className="w-full bg-blue-600 hover:bg-blue-700"
                      disabled={isAnalyzingImage || isAdding}
                    >
                      <Brain className="w-4 h-4 mr-2" />
                      Add Item with AI Analysis
                    </Button>
                  </div>
                </DialogContent>
              </Dialog>
            </div>
          </div>
        </div>
      </div>

      <div className="container mx-auto px-6 py-8">
        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 mb-8">
          <Card className="bg-gray-900/50 border-gray-700 backdrop-blur-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">Total Items</p>
                  <p className="text-2xl font-bold text-white">{items.length}</p>
                </div>
                <div className="w-12 h-12 bg-blue-500/20 rounded-lg flex items-center justify-center">
                  <Calendar className="w-6 h-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900/50 border-gray-700 backdrop-blur-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">Active</p>
                  <p className="text-2xl font-bold text-blue-400">
                    {items.filter((item) => item.status === "active").length}
                  </p>
                </div>
                <div className="w-12 h-12 bg-blue-500/20 rounded-lg flex items-center justify-center">
                  <Clock className="w-6 h-6 text-blue-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900/50 border-gray-700 backdrop-blur-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">Overdue</p>
                  <p className="text-2xl font-bold text-red-400">
                    {items.filter((item) => item.status === "overdue").length}
                  </p>
                </div>
                <div className="w-12 h-12 bg-red-500/20 rounded-lg flex items-center justify-center">
                  <AlertTriangle className="w-6 h-6 text-red-400" />
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="bg-gray-900/50 border-gray-700 backdrop-blur-sm">
            <CardContent className="p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-400">Returned</p>
                  <p className="text-2xl font-bold text-green-400">
                    {items.filter((item) => item.status === "returned").length}
                  </p>
                </div>
                <div className="w-12 h-12 bg-green-500/20 rounded-lg flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6 text-green-400" />
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Search Bar */}
        <div className="mb-6">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-4 h-4" />
            <Input
              placeholder="Search items, borrowers, or categories..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="pl-10 bg-gray-900/50 border-gray-700 text-white placeholder-gray-400"
            />
          </div>
        </div>

        {/* Items List */}
        <Tabs defaultValue="all" className="space-y-6">
          <TabsList className="bg-red-50 border-red-700">
            <TabsTrigger value="all" className="data-[state=active]:bg-blue-600">
              All Items
            </TabsTrigger>
            <TabsTrigger value="active" className="data-[state=active]:bg-blue-600">
              Active
            </TabsTrigger>
            <TabsTrigger value="overdue" className="data-[state=active]:bg-red-600">
              Overdue
            </TabsTrigger>
            <TabsTrigger value="returned" className="data-[state=active]:bg-green-600">
              Returned
            </TabsTrigger>
          </TabsList>

          <TabsContent value="all" className="space-y-4">
            {filteredItems.length > 0 ? (

              filteredItems.map((item) => (
                <Card
                  key={item.id}
                  className="bg-gray-900/50 border-gray-700 backdrop-blur-sm hover:bg-gray-900/70 transition-colors"
                >
                  <CardContent className="p-6">
                    <div className="flex items-start justify-between">
                      <div className="flex space-x-4 flex-1">
                        {item.image && (
                          <div className="flex-shrink-0">
                            <img
                              src={item.image || "/placeholder.svg"}
                              alt={item.name}
                              className="w-16 h-16 object-cover rounded-lg border border-gray-600"
                            />
                          </div>
                        )}
                        <div className="flex-1">
                          <div className="flex items-center space-x-3 mb-2">
                            <h3 className="text-lg font-semibold text-white">{item.name}</h3>
                            <Badge className={getStatusColor(item.status)}>
                              {item.status.charAt(0).toUpperCase() + item.status.slice(1)}
                            </Badge>
                            {item.category && (
                              <Badge variant="outline" className="border-gray-600 text-gray-300">
                                {item.category}
                              </Badge>
                            )}
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-sm">
                            <div className="flex items-center space-x-2">
                              <User className="w-4 h-4 text-gray-400" />
                              <span className="text-gray-300">{item.borrower}</span>
                            </div>
                            <div className="flex items-center space-x-2">
                              <Calendar className="w-4 h-4 text-gray-400" />
                              <span className="text-gray-300">Due: {item.expectedReturn}</span>
                            </div>
                            {item.aiPredictedReturn && (
                              <div className="flex items-center space-x-2">
                                <Brain className="w-4 h-4 text-purple-400" />
                                <span className="text-purple-300">AI Predicts: {item.aiPredictedReturn}</span>
                              </div>
                            )}
                          </div>
                          {item.description && <p className="text-gray-400 mt-2 text-sm">{item.description}</p>}
                        </div>
                      </div>
                      <div className="flex flex-col items-end space-y-2">
                        {item.riskScore !== undefined && (
                          <div className="text-right">
                            <p className="text-xs text-gray-400">Risk Score</p>
                            <p className={`text-lg font-bold ${getRiskColor(item.riskScore)}`}>{item.riskScore}%</p>
                          </div>
                        )}
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-gray-600 text-gray-300 hover:bg-gray-800 bg-transparent"
                          onClick={() => {
                            setItems(
                              items.map((i) =>
                                i.id === item.id ? { ...i, status: i.status === "returned" ? "active" : "returned" } : i,
                              ),
                            )
                            toast({
                              title: item.status === "returned" ? "Item Marked as Active" : "Item Marked as Returned",
                              description: `${item.name} status updated successfully.`,
                            })
                          }}
                        >
                          {item.status === "returned" ? "Mark Active" : "Mark Returned"}
                        </Button>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))

            ) : (

              <ReturnNoDataFoundComponent value={""} />

            )}
          </TabsContent>

          <TabsContent value="active" className="space-y-4">
            {activeItems.length > 0 ?
              (
                activeItems
                  .filter(
                    (item) =>
                      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      item.borrower.toLowerCase().includes(searchTerm.toLowerCase()),
                  )
                  .map((item) => (
                    <Card key={item.id} className="bg-gray-900/50 border-gray-700 backdrop-blur-sm">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-lg font-semibold text-white">{item.name}</h3>
                              <Badge className="bg-blue-500/20 text-blue-400 border-blue-500/30">Active</Badge>
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center space-x-2">
                                <User className="w-4 h-4 text-gray-400" />
                                <span className="text-gray-300">{item.borrower}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Calendar className="w-4 h-4 text-gray-400" />
                                <span className="text-gray-300">Due: {item.expectedReturn}</span>
                              </div>
                            </div>
                          </div>
                          <Button
                            size="sm"
                            className="bg-green-600 hover:bg-green-700"
                            onClick={() => {
                              setItems(items.map((i) => (i.id === item.id ? { ...i, status: "returned" } : i)))
                              toast({
                                title: "Item Returned",
                                description: `${item.name} has been marked as returned.`,
                              })
                            }}
                          >
                            Mark Returned
                          </Button>
                        </div>
                      </CardContent>
                    </Card>
                  ))

              ) : (
                <ReturnNoDataFoundComponent value={"Active"} />
              )
            }
          </TabsContent>

          <TabsContent value="overdue" className="space-y-4">
            {overdueItems.length > 0 ?

              (
                overdueItems
                  .filter(
                    (item) =>
                      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      item.borrower.toLowerCase().includes(searchTerm.toLowerCase()),
                  )
                  .map((item) => (
                    <Card key={item.id} className="bg-red-900/20 border-red-700 backdrop-blur-sm">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-lg font-semibold text-white">{item.name}</h3>
                              <Badge className="bg-red-500/20 text-red-400 border-red-500/30">Overdue</Badge>
                              <AlertTriangle className="w-4 h-4 text-red-400" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center space-x-2">
                                <User className="w-4 h-4 text-gray-400" />
                                <span className="text-gray-300">{item.borrower}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Calendar className="w-4 h-4 text-red-400" />
                                <span className="text-red-300">Was due: {item.expectedReturn}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex space-x-2">
                            <Button
                              size="sm"
                              variant="outline"
                              className="border-yellow-600 text-yellow-400 hover:bg-yellow-900/20 bg-transparent"
                            >
                              Send Reminder
                            </Button>
                            <Button
                              size="sm"
                              className="bg-green-600 hover:bg-green-700"
                              onClick={() => {
                                setItems(items.map((i) => (i.id === item.id ? { ...i, status: "returned" } : i)))
                                toast({
                                  title: "Item Returned",
                                  description: `${item.name} has been marked as returned.`,
                                })
                              }}
                            >
                              Mark Returned
                            </Button>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))

              ) : (

                <ReturnNoDataFoundComponent value={"OverDue"} />

              )
            }

          </TabsContent>

          <TabsContent value="returned" className="space-y-4">
            {returnedItems.length > 0 ?
              (
                returnedItems
                  .filter(
                    (item) =>
                      item.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                      item.borrower.toLowerCase().includes(searchTerm.toLowerCase()),
                  )
                  .map((item) => (
                    <Card key={item.id} className="bg-green-900/20 border-green-700 backdrop-blur-sm">
                      <CardContent className="p-6">
                        <div className="flex items-start justify-between">
                          <div className="flex-1">
                            <div className="flex items-center space-x-3 mb-2">
                              <h3 className="text-lg font-semibold text-white">{item.name}</h3>
                              <Badge className="bg-green-500/20 text-green-400 border-green-500/30">Returned</Badge>
                              <CheckCircle2 className="w-4 h-4 text-green-400" />
                            </div>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                              <div className="flex items-center space-x-2">
                                <User className="w-4 h-4 text-gray-400" />
                                <span className="text-gray-300">{item.borrower}</span>
                              </div>
                              <div className="flex items-center space-x-2">
                                <Calendar className="w-4 h-4 text-gray-400" />
                                <span className="text-gray-300">Was due: {item.expectedReturn}</span>
                              </div>
                            </div>
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  ))
              ) :
              (
                <ReturnNoDataFoundComponent value={"Return"} />
              )
            }
          </TabsContent>
        </Tabs>
      </div>

      {/* Footer with Personal Profile */}
      <footer className="border-t border-gray-800 bg-gradient-to-r from-gray-900/80 to-gray-800/80 backdrop-blur-sm mt-16">
        <div className="container mx-auto px-6 py-12">
          <div className="flex flex-col lg:flex-row items-center justify-between space-y-8 lg:space-y-0">
            {/* Profile Info */}
            <div className="flex flex-col md:flex-row items-center space-y-4 md:space-y-0 md:space-x-6">
              <div className="relative">
                <div className="w-16 h-16 bg-gradient-to-br from-blue-500 via-purple-600 to-pink-500 rounded-full flex items-center justify-center shadow-lg">
                  <UserCircle className="w-10 h-10 text-white" />
                </div>
                <div className="absolute -bottom-1 -right-1 w-5 h-5 bg-green-500 rounded-full border-2 border-gray-900 flex items-center justify-center">
                  <div className="w-1.5 h-1.5 bg-white rounded-full"></div>
                </div>
              </div>
              <div className="text-center md:text-left">
                <h3 className="text-xl font-bold bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent">
                  Sathis Kumar R
                </h3>
                <p className="text-gray-400 text-sm">Full Stack Developer & AI Enthusiast</p>
                <div className="flex items-center justify-center md:justify-start space-x-2 mt-1">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
                  <span className="text-xs text-gray-500">Available for opportunities</span>
                </div>
              </div>
            </div>

            {/* Contact Links */}
            <div className="flex flex-wrap items-center justify-center gap-3">
              <a
                href="mailto:sksathis2002@gmail.com"
                className="group flex items-center space-x-2 px-3 py-2 bg-gray-800/50 hover:bg-gray-700/50 border border-gray-600 hover:border-gray-500 rounded-lg transition-all duration-200 hover:scale-105"
              >
                <Mail className="w-4 h-4 text-blue-400 group-hover:text-blue-300" />
                <span className="text-sm text-gray-300 group-hover:text-white">Email</span>
              </a>

              <a
                href="https://www.linkedin.com/in/sathiskumarramesh/"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center space-x-2 px-3 py-2 bg-gray-800/50 hover:bg-blue-600/20 border border-gray-600 hover:border-blue-500 rounded-lg transition-all duration-200 hover:scale-105"
              >
                <Linkedin className="w-4 h-4 text-blue-400 group-hover:text-blue-300" />
                <span className="text-sm text-gray-300 group-hover:text-white">LinkedIn</span>
                <ExternalLink className="w-3 h-3 text-gray-500 group-hover:text-blue-300" />
              </a>

              <a
                href="https://github.com/sathiskumar30"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center space-x-2 px-3 py-2 bg-gray-800/50 hover:bg-gray-600/20 border border-gray-600 hover:border-gray-400 rounded-lg transition-all duration-200 hover:scale-105"
              >
                <Github className="w-4 h-4 text-gray-400 group-hover:text-white" />
                <span className="text-sm text-gray-300 group-hover:text-white">GitHub</span>
                <ExternalLink className="w-3 h-3 text-gray-500 group-hover:text-gray-300" />
              </a>

              <a
                href="https://my-portfolio-inky-two-50.vercel.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="group flex items-center space-x-2 px-3 py-2 bg-gradient-to-r from-purple-600/20 to-pink-600/20 hover:from-purple-600/30 hover:to-pink-600/30 border border-purple-500/30 hover:border-purple-400/50 rounded-lg transition-all duration-200 hover:scale-105"
              >
                <Sparkles className="w-4 h-4 text-purple-400 group-hover:text-purple-300" />
                <span className="text-sm text-gray-300 group-hover:text-white">Portfolio</span>
                <ExternalLink className="w-3 h-3 text-gray-500 group-hover:text-purple-300" />
              </a>
            </div>
          </div>

          {/* Footer Bottom */}
          <div className="border-t border-gray-700 mt-8 pt-6">
            <div className="flex flex-col md:flex-row items-center justify-between space-y-4 md:space-y-0">
              <div className="flex items-center space-x-2 text-gray-400 text-sm">
                <Brain className="w-4 h-4 text-blue-400" />
                <span>Built with Next.js, TypeScript & AI</span>
              </div>
              <div className="text-gray-500 text-sm">
                © 2025 Sathis Kumar. All rights reserved.
              </div>
            </div>
          </div>
        </div>
      </footer>

      <Toaster />
    </div>
  )
}
